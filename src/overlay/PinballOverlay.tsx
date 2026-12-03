import { useCallback, useEffect, useRef, useState } from "react";

/* -------------------------------------------------------------------------- */
/*  PinballOverlay                                                            */
/*  Un flipper qui se superpose à n'importe quelle page HTML.                 */
/*  - Un lanceur à ressort sur le côté : maintenir (souris, doigt ou Espace)  */
/*    pour armer, relâcher pour lancer la bille vers le haut.                 */
/*  - La bille rebondit sur les blocs HTML de la page et les casse.           */
/*  - La page reste utilisable : le canvas ignore les clics.                  */
/* -------------------------------------------------------------------------- */

export interface PinballOverlayProps {
  /** URL de l'image servant de bille (PNG/SVG/JPG...). Sinon : bille métal. */
  sprite?: string;
  /** Image du lanceur (ressort/piston). Étirée entre la bille et le bas de l'écran : elle se comprime quand on arme. */
  plungerSprite?: string;
  /** Image utilisée pour chaque éclat quand un bloc casse. Sinon : petits rectangles de la couleur du bloc. */
  debrisSprite?: string;
  /** Diamètre de la bille en px. */
  ballSize?: number;
  /** Côté du lanceur. */
  side?: "left" | "right";
  /** Sélecteur CSS des blocs "cassables". Seules les feuilles (sans enfant ciblé) comptent. */
  selector?: string;
  /** "break" : les blocs cassent après `hitsToBreak` impacts. "bounce" : rebond seulement. */
  mode?: "break" | "bounce";
  hitsToBreak?: number;
  /** "drain" : la bille tombée en bas retourne au lanceur. "bounce" : le bas rebondit aussi. */
  floor?: "drain" | "bounce";
  gravity?: number; // px/s²
  restitution?: number; // 0..1
  zIndex?: number;
  /** Autoriser la barre Espace pour armer/lancer. */
  enableSpaceKey?: boolean;
  onBreak?: (el: Element) => void;
  onLose?: () => void;
  /** Dessine en rouge le contour de chaque bloc que la bille peut toucher. */
  debug?: boolean;
}

// Blocs de niveau "bloc" : évite les rects bancals des éléments inline multi-lignes.
const DEFAULT_SELECTOR =
  "h1,h2,h3,h4,h5,h6,p,li,img,video,canvas,svg,button,input,textarea,select,label,blockquote,pre,td,th,figcaption,a,div";

type Phase = "ready" | "charging" | "flying";

interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  life: number;
  maxLife: number;
  color: string;
}

interface Sim {
  W: number;
  H: number;
  phase: Phase;
  power: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  stuck: number;
  targets: Element[];
  debris: Debris[];
}

/** Charge une image dans une ref (lisible par la boucle d'animation sans re-render). */
function useImage(src?: string) {
  const ref = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    ref.current = null;
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      ref.current = img;
    };
    img.src = src;
  }, [src]);
  return ref;
}

const PULL = 60; // course de recul du ressort (px)
const LANE_MARGIN = 38; // distance du centre de la bille au bord de l'écran

export default function PinballOverlay({
  sprite,
  plungerSprite,
  debrisSprite,
  ballSize = 36,
  side = "right",
  selector = DEFAULT_SELECTOR,
  mode = "break",
  hitsToBreak = 2,
  floor = "drain",
  gravity = 1800,
  restitution = 0.82,
  zIndex = 2147483000,
  enableSpaceKey = true,
  onBreak,
  onLose,
  debug = false,
}: PinballOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useImage(sprite);
  const plungerRef = useImage(plungerSprite);
  const debrisRef = useImage(debrisSprite);
  const [brokenCount, setBrokenCount] = useState(0);

  const sim = useRef<Sim>({
    W: 0,
    H: 0,
    phase: "ready",
    power: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    stuck: 0,
    targets: [],
    debris: [],
  });

  // Éléments cassés -> valeur d'origine de style.visibility (pour restaurer).
  const brokenRef = useRef(new Map<Element, string>());
  const hpRef = useRef(new WeakMap<Element, number>());
  const lastHitRef = useRef(new WeakMap<Element, number>());

  // Les props lues par la boucle d'animation sans la relancer.
  const cfg = useRef({ ballSize, side, selector, mode, hitsToBreak, floor, gravity, restitution, onBreak, onLose, debug });
  cfg.current = { ballSize, side, selector, mode, hitsToBreak, floor, gravity, restitution, onBreak, onLose, debug };

  /* --------------------------- Cibles (blocs HTML) ------------------------ */
  const refreshTargets = useCallback(() => {
    const sel = cfg.current.selector;
    const all = Array.from(document.querySelectorAll(sel));
    sim.current.targets = all
      .filter((el) => {
        if (el.closest("[data-pinball-ignore]")) return false;
        if (brokenRef.current.has(el)) return false;
        if (el.querySelector(sel)) return false; // on ne garde que les feuilles
        const cv = (el as HTMLElement).checkVisibility;
        return typeof cv === "function" ? cv.call(el, { visibilityProperty: true }) : true;
      })
      .slice(0, 800);
  }, []);

  /* ------------------------------ Réinitialiser --------------------------- */
  const reset = useCallback(() => {
    brokenRef.current.forEach((prev, el) => {
      (el as HTMLElement).style.visibility = prev;
    });
    brokenRef.current.clear();
    hpRef.current = new WeakMap();
    setBrokenCount(0);
    refreshTargets();
  }, [refreshTargets]);

  // Restaure la page au démontage.
  useEffect(() => () => reset(), [reset]);

  /* ---------------------------- Effets de casse --------------------------- */
  const flash = (el: Element) => {
    (el as HTMLElement).animate?.(
      [
        { transform: "scale(1)", filter: "brightness(1)" },
        { transform: "scale(1.04) rotate(0.6deg)", filter: "brightness(1.35)" },
        { transform: "scale(1)", filter: "brightness(1)" },
      ],
      { duration: 160 }
    );
  };

  const breakElement = useCallback((el: Element, hitX: number, hitY: number) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const transparent = cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent";
    const color = el.tagName === "IMG" || el.tagName === "VIDEO" ? "#8a8f98" : transparent ? cs.color : cs.backgroundColor;

    const count = Math.max(8, Math.min(28, Math.round((r.width * r.height) / 1500)));
    for (let i = 0; i < count; i++) {
      const px = r.left + Math.random() * r.width;
      const py = r.top + Math.random() * r.height;
      const dx = px - hitX;
      const dy = py - hitY;
      const d = Math.hypot(dx, dy) || 1;
      const life = 0.8 + Math.random() * 0.8;
      sim.current.debris.push({
        x: px,
        y: py,
        vx: (dx / d) * (120 + Math.random() * 360) + (Math.random() - 0.5) * 120,
        vy: (dy / d) * (120 + Math.random() * 360) - Math.random() * 200,
        w: 4 + Math.random() * 10,
        h: 3 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 14,
        life,
        maxLife: life,
        color,
      });
    }

    const html = el as HTMLElement;
    brokenRef.current.set(el, html.style.visibility);
    html.style.visibility = "hidden";
    setBrokenCount(brokenRef.current.size);
    cfg.current.onBreak?.(el);
  }, []);

  const registerHit = useCallback(
    (el: Element, hitX: number, hitY: number) => {
      const now = performance.now();
      if (now - (lastHitRef.current.get(el) ?? 0) < 150) return;
      lastHitRef.current.set(el, now);

      if (cfg.current.mode === "bounce") return flash(el);
      const hp = (hpRef.current.get(el) ?? cfg.current.hitsToBreak) - 1;
      hpRef.current.set(el, hp);
      if (hp <= 0) breakElement(el, hitX, hitY);
      else flash(el);
    },
    [breakElement]
  );

  /* ------------------------------ Lancement ------------------------------- */
  const startCharge = useCallback(() => {
    const s = sim.current;
    if (s.phase !== "ready") return;
    s.phase = "charging";
    s.power = 0;
  }, []);

  const release = useCallback(() => {
    const s = sim.current;
    if (s.phase !== "charging") return;
    refreshTargets();
    const { gravity: g, side: sd } = cfg.current;
    // vitesse max : atteint tout juste le haut de la fenêtre (+ marge)
    const vmax = Math.sqrt(2 * g * s.H) * 1.08;
    const v = vmax * (0.4 + 0.6 * s.power);
    const dir = sd === "right" ? -1 : 1;
    s.vy = -v;
    s.vx = dir * (250 + Math.random() * 450) * (0.6 + 0.4 * s.power);
    s.phase = "flying";
    s.stuck = 0;
  }, [refreshTargets]);

  /* ------------------------------ Clavier --------------------------------- */
  useEffect(() => {
    if (!enableSpaceKey) return;
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e.target)) return;
      e.preventDefault();
      if (!e.repeat) startCharge();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e.target)) return;
      release();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [enableSpaceKey, startCharge, release]);

  /* ---------------- Canvas, DOM observé, boucle de simulation ------------- */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const s = sim.current;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      s.W = window.innerWidth;
      s.H = window.innerHeight;
      canvas.width = s.W * dpr;
      canvas.height = s.H * dpr;
      canvas.style.width = s.W + "px";
      canvas.style.height = s.H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // Les blocs peuvent apparaître/disparaître : on rafraîchit (avec debounce).
    let timer = 0;
    const mo = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refreshTargets, 300);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    refreshTargets();

    const laneX = () => (cfg.current.side === "right" ? s.W - LANE_MARGIN : LANE_MARGIN);
    const restY = () => s.H - 118;

    const lose = () => {
      s.phase = "ready";
      s.power = 0;
      cfg.current.onLose?.();
    };

    /* ------------------------------ Physique ------------------------------ */
    const update = (dt: number) => {
      const { ballSize: size, gravity: g, restitution: e, floor: fl } = cfg.current;
      const R = size / 2;

      // Débris
      for (const d of s.debris) {
        d.vy += g * 0.8 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.rot += d.vr * dt;
        d.life -= dt;
      }
      s.debris = s.debris.filter((d) => d.life > 0);

      if (s.phase === "charging") s.power = Math.min(1, s.power + dt);

      if (s.phase !== "flying") {
        s.x = laneX();
        s.y = restY() + s.power * PULL;
        s.vx = s.vy = 0;
        return;
      }

      // Rects calculés une fois par frame
      const rects: { el: Element; r: DOMRect }[] = [];
      for (const el of s.targets) {
        if (brokenRef.current.has(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) continue;
        if (r.width * r.height > 0.5 * s.W * s.H) continue; // fonds, wrappers
        if (r.right < 0 || r.left > s.W || r.bottom < 0 || r.top > s.H) continue;
        rects.push({ el, r });
      }

      const speed = Math.hypot(s.vx, s.vy);
      const n = Math.min(8, Math.max(1, Math.ceil((speed * dt) / (R * 0.5))));
      const h = dt / n;

      for (let i = 0; i < n; i++) {
        s.vy += g * h;
        s.x += s.vx * h;
        s.y += s.vy * h;

        // Murs
        if (s.x < R) {
          s.x = R;
          s.vx = Math.abs(s.vx) * e;
        } else if (s.x > s.W - R) {
          s.x = s.W - R;
          s.vx = -Math.abs(s.vx) * e;
        }
        if (s.y < R) {
          s.y = R;
          s.vy = Math.abs(s.vy) * e;
          // le plafond renvoie la bille vers l'intérieur de la page
          s.vx = (cfg.current.side === "right" ? -1 : 1) * (150 + Math.random() * 450);
        }
        if (fl === "bounce" && s.y > s.H - R) {
          s.y = s.H - R;
          s.vy = -Math.abs(s.vy) * e;
        }

        // Blocs
        for (const { el, r } of rects) {
          if (brokenRef.current.has(el)) continue;
          const cx = Math.max(r.left, Math.min(s.x, r.right));
          const cy = Math.max(r.top, Math.min(s.y, r.bottom));
          const dx = s.x - cx;
          const dy = s.y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= R * R) continue;

          let nx: number, ny: number, pen: number;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            nx = dx / d;
            ny = dy / d;
            pen = R - d;
          } else {
            // centre à l'intérieur : sortir par le côté le plus proche
            const dl = s.x - r.left;
            const dr = r.right - s.x;
            const dtp = s.y - r.top;
            const db = r.bottom - s.y;
            const m = Math.min(dl, dr, dtp, db);
            if (m === dl) [nx, ny] = [-1, 0];
            else if (m === dr) [nx, ny] = [1, 0];
            else if (m === dtp) [nx, ny] = [0, -1];
            else [nx, ny] = [0, 1];
            pen = m + R;
          }
          s.x += nx * pen;
          s.y += ny * pen;

          const vn = s.vx * nx + s.vy * ny;
          if (vn < 0) {
            s.vx -= (1 + e) * vn * nx;
            s.vy -= (1 + e) * vn * ny;
            s.vx += (Math.random() - 0.5) * 40; // évite les rebonds trop parfaits
            if (-vn > 120) registerHit(el, cx, cy);
          }
        }
      }

      // Limite de vitesse + rotation du sprite
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > 3000) {
        s.vx *= 3000 / sp;
        s.vy *= 3000 / sp;
      }
      s.angle += (s.vx * dt) / R;

      // Bille coincée : coup de pouce
      s.stuck = sp < 40 ? s.stuck + dt : 0;
      if (s.stuck > 1.5) {
        s.vy = -600;
        s.vx = (Math.random() - 0.5) * 600;
        s.stuck = 0;
      }

      // Drain
      if (fl === "drain" && s.y > s.H + R + 10) lose();
    };

    /* ------------------------------ Rendu --------------------------------- */
    const drawBall = (x: number, y: number, R: number, angle: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      const img = imgRef.current;
      if (img) {
        ctx.drawImage(img, -R, -R, R * 2, R * 2);
      } else {
        const grad = ctx.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.1, 0, 0, R);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.5, "#aeb4bd");
        grad.addColorStop(1, "#4a4f57");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawLauncher = () => {
      const R = cfg.current.ballSize / 2;
      const x = laneX();
      const baseY = s.H - 14;
      const handleY = s.y + R + 6;

      // image personnalisée : étirée entre la bille et le bas de l'écran
      const pimg = plungerRef.current;
      if (pimg) {
        const w = 44;
        ctx.drawImage(pimg, x - w / 2, handleY, w, Math.max(8, baseY + 14 - handleY));
        return;
      }

      // ressort en zigzag
      ctx.save();
      ctx.strokeStyle = "#7b818c";
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      const coils = 9;
      const len = baseY - handleY;
      ctx.moveTo(x, baseY);
      for (let i = 1; i <= coils; i++) {
        ctx.lineTo(x + (i % 2 ? -10 : 10), baseY - (len * i) / (coils + 1));
      }
      ctx.lineTo(x, handleY);
      ctx.stroke();

      // poignée : vire du gris au rouge selon la puissance
      const p = s.power;
      ctx.fillStyle = `rgb(${Math.round(110 + 130 * p)}, ${Math.round(116 - 60 * p)}, ${Math.round(126 - 70 * p)})`;
      const hw = 24;
      ctx.beginPath();
      ctx.roundRect(x - hw / 2, handleY - 5, hw, 10, 4);
      ctx.fill();
      ctx.restore();
    };

    const draw = () => {
      ctx.clearRect(0, 0, s.W, s.H);
      if (cfg.current.debug) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,40,40,.8)";
        ctx.lineWidth = 1;
        for (const el of s.targets) {
          if (brokenRef.current.has(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 10 || r.height < 10 || r.width * r.height > 0.5 * s.W * s.H) continue;
          ctx.strokeRect(r.left, r.top, r.width, r.height);
        }
        ctx.restore();
      }
      drawLauncher();
      drawBall(s.x, s.y, cfg.current.ballSize / 2, s.angle);
      for (const d of s.debris) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, d.life / d.maxLife);
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        const dimg = debrisRef.current;
        if (dimg) {
          const size = d.w * 2.5;
          ctx.drawImage(dimg, -size / 2, -size / 2, size, size);
        } else {
          ctx.fillStyle = d.color;
          ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
        }
        ctx.restore();
      }
    };

    let last = performance.now();
    let raf = 0;
    const frame = (t: number) => {
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    // Rafraîchit les cibles pendant le vol (scroll, animations de la page...)
    const iv = window.setInterval(() => {
      if (s.phase === "flying") refreshTargets();
    }, 1000);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(iv);
      window.clearTimeout(timer);
      window.removeEventListener("resize", resize);
      mo.disconnect();
    };
  }, [refreshTargets, registerHit]);

  /* -------------------------------- UI ------------------------------------ */
  const right = side === "right";
  const base: React.CSSProperties = { position: "fixed", zIndex };

  return (
    <>
      <canvas ref={canvasRef} data-pinball-ignore style={{ ...base, inset: 0, pointerEvents: "none" }} />

      {/* Zone tactile du lanceur : maintenir pour armer, relâcher pour tirer */}
      <div
        data-pinball-ignore
        role="button"
        aria-label="Lanceur de flipper : maintenir pour armer, relâcher pour lancer"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          startCharge();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        style={{
          ...base,
          bottom: 0,
          [right ? "right" : "left"]: 0,
          width: 76,
          height: 150,
          touchAction: "none",
          cursor: "grab",
          userSelect: "none",
        }}
      />

      {/* Compteur + remise à zéro */}
      <div
        data-pinball-ignore
        style={{
          ...base,
          bottom: 160,
          [right ? "right" : "left"]: 8,
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "4px 8px",
          font: "600 12px/1 system-ui, sans-serif",
          color: "#fff",
          background: "rgba(30,33,38,.82)",
          borderRadius: 999,
        }}
      >
        <span aria-live="polite">{brokenCount} cassé{brokenCount > 1 ? "s" : ""}</span>
        <button
          onClick={reset}
          disabled={brokenCount === 0}
          title="Restaurer la page"
          style={{
            all: "unset",
            cursor: brokenCount ? "pointer" : "default",
            opacity: brokenCount ? 1 : 0.4,
            padding: "0 2px",
          }}
        >
          Restaurer
        </button>
      </div>
    </>
  );
}
