import './Overlay.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactElement } from 'react'
import { EMOTION_STATUS, EMOTION_IMAGE, IMAGE_FILE, THINKING_STATUS, isEmotion } from './emotion.ts'
import type { Emotion } from './emotion.ts'
import { FrancisFace } from './FrancisFace.tsx'
import { Markdown } from './Markdown.tsx'
import { useOverlay } from './OverlayContext.tsx'

type ChatMessage = {
    role: 'user' | 'model'
    text: string
    /** Signature serveur d'une réponse de Francis (prouve que ce tour d'assistant n'est pas falsifié). */
    sig?: string
    emotion?: Emotion
    /** Réponse de repli affichée quand une tentative de détournement a été repoussée. */
    blocked?: boolean
    /** Message d'accueil local : jamais envoyé au serveur. */
    local?: boolean
    /** Réponse qui vient d'arriver : elle s'écrit progressivement. */
    fresh?: boolean
}

type ApiReply = { reply?: string; emotion?: string; sig?: string; blocked?: boolean; error?: string }

const MAX_LENGTH = 1500
const MOOD_DECAY_MS = 18000

const GREETING: ChatMessage = {
    role: 'model',
    emotion: 'content',
    local: true,
    text: "Salut ! **Francis GarcIA** au clavier 🎮\n\nJe connais les salles du musée **Cloud** et **Blockchain**, et je réponds avec zéro câble RJ45 qui traîne. Une question ?",
}

const SUGGESTIONS = [
    "C'est quoi le cloud ?",
    'Comment fonctionne la blockchain ?',
    'Qui est Michel SOUPEDEVER ?',
    "Raconte une blague d'informaticien",
]

const THINKING_LINES = [
    'Francis ajuste son casque…',
    'Francis fouille les logs du musée…',
    'Francis consulte son canard en plastique…',
    'Francis ouvre 47 onglets…',
    'Francis recompile sa réponse…',
    'Francis lance un ping vers Gemini…',
]

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

/** Texte de Francis qui s'écrit progressivement ; un clic sur la bulle affiche tout de suite la suite. */
function BotText({ text, animate, onProgress }: { text: string; animate: boolean; onProgress: () => void }): ReactElement {
    const [shown, setShown] = useState(animate && !prefersReducedMotion() ? 0 : text.length)
    const [skipped, setSkipped] = useState(false)
    const typing = shown < text.length && !skipped

    useEffect(() => {
        if (shown >= text.length || skipped) return
        const total = text.length
        const duration = Math.min(Math.max((total / 140) * 1000, 600), 3200)
        const start = performance.now()
        let frame = 0
        const tick = (now: number) => {
            const progress = Math.min(1, (now - start) / duration)
            let count = Math.floor(total * progress)
            const code = text.charCodeAt(count - 1)
            if (code >= 0xd800 && code <= 0xdbff) count++ // ne pas couper un emoji en deux
            setShown(count)
            onProgress()
            if (progress < 1) frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(frame)
        // Le texte d'un message ne change jamais ; `shown` ne doit pas relancer l'effet.
    }, [skipped])

    return (
        <div className={typing ? 'is-typing' : undefined} onClick={typing ? () => setSkipped(true) : undefined}>
            <Markdown text={skipped ? text : text.slice(0, shown)} />
        </div>
    )
}

function Typing(): ReactElement {
    const [line, setLine] = useState(() => Math.floor(Math.random() * THINKING_LINES.length))
    useEffect(() => {
        const id = window.setInterval(() => setLine((current) => (current + 1) % THINKING_LINES.length), 1800)
        return () => window.clearInterval(id)
    }, [])
    return (
        <div className="ov-chat__typing" role="status">
            <span className="ov-chat__dots" aria-hidden="true"><i /><i /><i /></span>
            <span>{THINKING_LINES[line]}</span>
        </div>
    )
}

export function FrancisChat({ open, onClose, onInterrogate }: { open: boolean; onClose: () => void; onInterrogate?: () => void }): ReactElement {
    const { mood, setMood } = useOverlay()
    const [messages, setMessages] = useState<ChatMessage[]>([GREETING])
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [announce, setAnnounce] = useState('')
    const transcriptRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const requestId = useRef(0)

    const scrollToBottom = useCallback((force = false) => {
        const box = transcriptRef.current
        if (!box) return
        const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120
        if (force || nearBottom) box.scrollTop = box.scrollHeight
    }, [])

    useEffect(() => { scrollToBottom(true) }, [messages, busy, scrollToBottom])

    useEffect(() => {
        if (open) inputRef.current?.focus({ preventScroll: true })
    }, [open])

    // L'humeur retombe à neutre quand Francis se calme.
    useEffect(() => {
        if (mood.emotion === 'neutre' || mood.thinking) return
        const id = window.setTimeout(() => setMood({ emotion: 'neutre' }), MOOD_DECAY_MS)
        return () => window.clearTimeout(id)
    }, [mood.emotion, mood.thinking, mood.burst, setMood])

    const ask = useCallback(async (history: ChatMessage[]) => {
        const id = ++requestId.current
        setBusy(true)
        setError(null)
        setMood({ thinking: true })

        try {
            // BASE_URL garde le chemin de l'API sous le sous-dossier de déploiement (ex. /~user/MuseeRuse/).
            const apiUrl = new URL(`${import.meta.env.BASE_URL}api/francis.php`, window.location.href)
            const payload = history
                .filter((message) => !message.local)
                .slice(-10)
                .map(({ role, text, sig }) => (role === 'model' && sig ? { role, text, sig } : { role, text }))
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: payload }),
            })
            const contentType = response.headers.get('content-type') ?? ''
            if (!contentType.includes('application/json')) {
                throw new Error(`L'API Francis ne renvoie pas de JSON (HTTP ${response.status}). Elle n'est probablement pas déployée ou son URL est incorrecte.`)
            }
            const data = await response.json() as ApiReply
            if (!response.ok || !data.reply) throw new Error(data.error ?? `Francis ne répond pas pour le moment (HTTP ${response.status}).`)
            if (id !== requestId.current) return

            const emotion: Emotion = isEmotion(data.emotion) ? data.emotion : 'neutre'
            setMessages((current) => [
                ...current.map((message) => (message.fresh ? { ...message, fresh: false } : message)),
                { role: 'model', text: data.reply as string, sig: data.sig, emotion, blocked: data.blocked === true, fresh: true },
            ])
            setAnnounce(data.reply.replace(/[*_`#>~]/g, ''))
            setMood({ emotion: data.blocked ? 'venere' : emotion, thinking: false, react: true })
        } catch (cause) {
            if (id !== requestId.current) return
            setError(cause instanceof Error ? cause.message : 'Une erreur réseau a coupé la conversation.')
            setMood({ emotion: 'perplexe', thinking: false, react: true })
        } finally {
            if (id === requestId.current) {
                setBusy(false)
                setMood({ thinking: false })
            }
        }
    }, [setMood])

    const submit = useCallback((raw: string) => {
        const text = raw.trim()
        if (!text || busy) return
        const next: ChatMessage[] = [...messages.map((message) => (message.fresh ? { ...message, fresh: false } : message)), { role: 'user', text }]
        setMessages(next)
        setDraft('')
        void ask(next)
    }, [ask, busy, messages])

    const onSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        submit(draft)
    }

    const retry = () => { if (!busy) void ask(messages) }

    const reset = () => {
        requestId.current++
        setMessages([GREETING])
        setDraft('')
        setError(null)
        setAnnounce('')
        setBusy(false)
        setMood({ emotion: 'content', thinking: false, react: true })
        inputRef.current?.focus({ preventScroll: true })
    }

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') { event.stopPropagation(); onClose() }
    }

    const status = mood.thinking ? THINKING_STATUS : EMOTION_STATUS[mood.emotion]
    const onlyGreeting = messages.length === 1

    return (
        <section
            className={`ov-chat mood-${mood.thinking ? 'thinking' : mood.emotion}`}
            role="dialog"
            aria-label="Discussion avec Francis"
            aria-modal="false"
            onKeyDown={onKeyDown}
        >
            <header className="ov-chat__header">
                <FrancisFace emotion={mood.emotion} thinking={mood.thinking} burst={mood.burst} className="ov-chat__avatar" />
                <div className="ov-chat__who">
                    <strong>Francis GarcIA</strong>
                    <span aria-live="polite">{status}</span>
                </div>
                {onInterrogate && (
                    <button type="button" className="ov-chat__reset det__enter" onClick={onInterrogate} aria-label="Jouer à démasquer l'IA" title="Mode détective : démasquer l'IA">🕵️</button>
                )}
                {!onlyGreeting && (
                    <button type="button" className="ov-chat__reset" onClick={reset} aria-label="Nouvelle conversation" title="Nouvelle conversation">↺</button>
                )}
            </header>

            <div className="ov-chat__messages" ref={transcriptRef}>
                {messages.map((message, index) => {
                    if (message.role === 'user') {
                        return <div className="ov-chat__row ov-chat__row--user" key={index}><p className="ov-chat__message ov-chat__message--user">{message.text}</p></div>
                    }
                    const emotion = message.emotion ?? 'neutre'
                    return (
                        <div className={`ov-chat__row ov-chat__row--model${message.fresh ? ' is-fresh' : ''}`} key={index}>
                            <img className="ov-chat__mini" src={asset(IMAGE_FILE[EMOTION_IMAGE[emotion]])} alt="" draggable={false} />
                            <div className={`ov-chat__message ov-chat__message--model is-${emotion}${message.blocked ? ' is-blocked' : ''}`}>
                                {message.blocked && <span className="ov-chat__shield">🛡️ Tentative de détournement repoussée</span>}
                                <BotText text={message.text} animate={message.fresh === true} onProgress={scrollToBottom} />
                            </div>
                        </div>
                    )
                })}

                {onlyGreeting && !busy && (
                    <div className="ov-chat__chips" role="group" aria-label="Questions suggérées">
                        {SUGGESTIONS.map((suggestion) => (
                            <button key={suggestion} type="button" onClick={() => submit(suggestion)}>{suggestion}</button>
                        ))}
                    </div>
                )}

                {busy && <Typing />}
            </div>

            {/* Annonce la réponse complète d'un coup aux lecteurs d'écran (l'effet machine à écrire les perturberait). */}
            <p className="ov-chat__sr-only" aria-live="polite">{announce}</p>

            {error && (
                <div className="ov-chat__error" role="alert">
                    <span>{error}</span>
                    <button type="button" onClick={retry} disabled={busy}>Réessayer</button>
                </div>
            )}

            <form className="ov-chat__form" onSubmit={onSubmit}>
                <label className="ov-chat__sr-only" htmlFor="francis-message">Votre question à Francis</label>
                <input
                    id="francis-message"
                    ref={inputRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={MAX_LENGTH}
                    placeholder="Posez une question…"
                    autoComplete="off"
                    enterKeyHint="send"
                    disabled={busy}
                />
                <button type="submit" disabled={busy || !draft.trim()} aria-label="Envoyer le message">Envoyer</button>
            </form>
            <p className="ov-chat__disclaimer">Francis peut se tromper. Ne partagez pas de données personnelles.</p>
        </section>
    )
}
