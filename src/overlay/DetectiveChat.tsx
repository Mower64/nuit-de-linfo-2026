import './Overlay.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClipboardEvent, FormEvent, KeyboardEvent, ReactElement } from 'react'
import { Markdown } from './Markdown.tsx'
import { FrancisFace } from './FrancisFace.tsx'
import { EMOTION_IMAGE, IMAGE_FILE } from './emotion.ts'
import type { Emotion } from './emotion.ts'
import { useOverlay } from './OverlayContext.tsx'

type Verdict = 'humain' | 'ia' | 'incertain'
type Meta = { thinkMs: number; pasted: boolean; keys: number }
type Msg = { role: 'user' | 'model'; text: string; meta?: Meta }
type Result = { verdict: Verdict; confidence: number; reasons: string[] }
type ApiReply = { reply?: string; suspicion?: number; done?: boolean; verdict?: string; confidence?: number; reasons?: string[]; error?: string }

const MIN_ANSWERS = 5
const MAX_ANSWERS = 8
const MAX_LENGTH = 1200

const INTRO =
    "🕵️ **Francis GarcIA, mode détective activé.**\n\nJe vais te poser quelques questions. Tu réponds **5 à 8 fois**, puis je rends mon verdict : humain ou IA ? Tu peux répondre toi-même ou envoyer une IA à ta place. Je prends les paris. Tu peux quitter l'interrogatoire à tout moment."

const OPENERS = [
    "Première question, et elle est simple : qu'est-ce que tu as mangé la dernière fois que tu as vraiment eu faim ? Détails exigés.",
    "Commençons par un souvenir : raconte-moi la dernière fois que tu t'es senti ridicule en public.",
    "Dis-moi quelque chose de **banal** qui s'est passé aujourd'hui. Pas de grande histoire : le détail qui ne sert à rien.",
]

const VERDICT_UI: Record<Verdict, { icon: string; title: string }> = {
    humain: { icon: '🧑', title: 'Verdict : HUMAIN' },
    ia: { icon: '🤖', title: 'Verdict : IA démasquée' },
    incertain: { icon: '🤷', title: 'Verdict : JE NE SAIS PAS' },
}

const THINKING = ['Francis relit ta déposition…', 'Francis lance son anti-cheat…', 'Francis cherche une incohérence…', 'Francis fronce les sourcils…']

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

const moodOf = (suspicion: number): Emotion => (suspicion >= 66 ? 'venere' : suspicion >= 36 ? 'perplexe' : 'content')

const pickOpener = () => OPENERS[Math.floor(Math.random() * OPENERS.length)]

export function DetectiveChat({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement {
    const { mood: faceMood, setMood } = useOverlay()
    const [messages, setMessages] = useState<Msg[]>(() => [{ role: 'model', text: pickOpener() }])
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [suspicion, setSuspicion] = useState(50)
    const [result, setResult] = useState<Result | null>(null)
    const [thinkLine, setThinkLine] = useState(0)
    const boxRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLTextAreaElement>(null)
    const shownAt = useRef(Date.now())
    const keys = useRef(0)
    const pasted = useRef(false)
    const requestId = useRef(0)

    const answers = messages.filter((m) => m.role === 'user').length

    useEffect(() => {
        const box = boxRef.current
        if (box) box.scrollTop = box.scrollHeight
    }, [messages, busy, result])

    useEffect(() => {
        if (open && !result) inputRef.current?.focus({ preventScroll: true })
    }, [open, result])

    useEffect(() => {
        if (!busy) return
        const id = window.setInterval(() => setThinkLine((line) => (line + 1) % THINKING.length), 1700)
        return () => window.clearInterval(id)
    }, [busy])

    const ask = useCallback(async (history: Msg[]) => {
        const id = ++requestId.current
        setBusy(true)
        setError(null)
        setMood({ thinking: true })
        try {
            const apiUrl = new URL(`${import.meta.env.BASE_URL}api/detective.php`, window.location.href)
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: history.map(({ role, text, meta }) => (meta ? { role, text, meta } : { role, text })) }),
            })
            if (!(response.headers.get('content-type') ?? '').includes('application/json')) {
                throw new Error(`L'API du détective ne répond pas en JSON (HTTP ${response.status}).`)
            }
            const data = (await response.json()) as ApiReply
            if (!response.ok || !data.reply) throw new Error(data.error ?? `Le détective ne répond pas (HTTP ${response.status}).`)
            if (id !== requestId.current) return
            setMessages([...history, { role: 'model', text: data.reply }])
            const level = typeof data.suspicion === 'number' ? data.suspicion : 50
            setSuspicion(level)
            setMood({ emotion: moodOf(level), thinking: false, react: true })
            shownAt.current = Date.now()
            if (data.done) {
                const verdict: Verdict = data.verdict === 'humain' || data.verdict === 'ia' ? data.verdict : 'incertain'
                setResult({ verdict, confidence: data.confidence ?? 50, reasons: data.reasons ?? [] })
            }
        } catch (cause) {
            if (id === requestId.current) setError(cause instanceof Error ? cause.message : 'Erreur réseau.')
        } finally {
            if (id === requestId.current) {
                setBusy(false)
                setMood({ thinking: false })
            }
        }
    }, [setMood])

    const submit = useCallback(() => {
        const text = draft.trim()
        if (!text || busy || result) return
        const meta: Meta = { thinkMs: Date.now() - shownAt.current, pasted: pasted.current, keys: keys.current }
        const next: Msg[] = [...messages, { role: 'user', text, meta }]
        keys.current = 0
        pasted.current = false
        setMessages(next)
        setDraft('')
        void ask(next)
    }, [ask, busy, draft, messages, result])

    const restart = () => {
        requestId.current++
        setMessages([{ role: 'model', text: pickOpener() }])
        setDraft('')
        setError(null)
        setResult(null)
        setSuspicion(50)
        setBusy(false)
        setMood({ emotion: 'neutre', thinking: false })
        keys.current = 0
        pasted.current = false
        shownAt.current = Date.now()
    }

    const onSubmit = (event: FormEvent) => {
        event.preventDefault()
        submit()
    }

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') {
            event.stopPropagation()
            onClose()
            return
        }
        if (event.target === inputRef.current) {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                submit()
            } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
                keys.current++
            }
        }
    }

    const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
        if (event.clipboardData.getData('text').length > 8) pasted.current = true
    }

    const mood = suspicion >= 66 ? 'venere' : suspicion >= 36 ? 'perplexe' : 'content'
    const ui = result ? VERDICT_UI[result.verdict] : null

    return (
        <section className={`ov-chat det mood-${mood}`} role="dialog" aria-label="Interrogatoire de Francis" aria-modal="false" onKeyDown={onKeyDown}>
            <header className="ov-chat__header">
                <FrancisFace emotion={faceMood.emotion} thinking={faceMood.thinking} burst={faceMood.burst} className="ov-chat__avatar" />
                <div className="ov-chat__who">
                    <strong>Francis GarcIA · mode détective</strong>
                    <span>{result ? 'Affaire classée' : `Interrogatoire · réponse ${Math.min(answers + (busy ? 0 : 1), MAX_ANSWERS)}/${MAX_ANSWERS}`}</span>
                </div>
                <button type="button" className="det__quit" onClick={() => { restart(); onClose() }} aria-label="Quitter l'interrogatoire">← Retour</button>
            </header>

            <div className="det__gauge" aria-label={`Suspicion : ${suspicion} sur 100`}>
                <span>🧑 humain</span>
                <div className="det__bar"><i style={{ width: `${suspicion}%` }} /></div>
                <span>IA 🤖</span>
            </div>

            <div className="ov-chat__messages" ref={boxRef}>
                <div className="ov-chat__row ov-chat__row--model">
                    <img className="ov-chat__mini" src={asset(IMAGE_FILE[EMOTION_IMAGE[moodOf(suspicion)]])} alt="" draggable={false} />
                    <div className="ov-chat__message ov-chat__message--model"><Markdown text={INTRO} /></div>
                </div>
                {messages.map((message, index) =>
                    message.role === 'user' ? (
                        <div className="ov-chat__row ov-chat__row--user" key={index}><p className="ov-chat__message ov-chat__message--user">{message.text}</p></div>
                    ) : (
                        <div className="ov-chat__row ov-chat__row--model" key={index}>
                            <img className="ov-chat__mini" src={asset(IMAGE_FILE[EMOTION_IMAGE[moodOf(suspicion)]])} alt="" draggable={false} />
                            <div className="ov-chat__message ov-chat__message--model"><Markdown text={message.text} /></div>
                        </div>
                    ),
                )}
                {busy && (
                    <div className="ov-chat__typing" role="status">
                        <span className="ov-chat__dots" aria-hidden="true"><i /><i /><i /></span>
                        <span>{THINKING[thinkLine]}</span>
                    </div>
                )}
                {result && ui && (
                    <div className={`det__verdict is-${result.verdict}`}>
                        <strong>{ui.icon} {ui.title}</strong>
                        <span>Certitude : {result.confidence} %</span>
                        {result.reasons.length > 0 && <ul>{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
                        <button type="button" onClick={restart}>Rejouer</button>
                    </div>
                )}
            </div>

            {error && (
                <div className="ov-chat__error" role="alert">
                    <span>{error}</span>
                    <button type="button" onClick={() => void ask(messages)} disabled={busy}>Réessayer</button>
                </div>
            )}

            <form className="ov-chat__form" onSubmit={onSubmit}>
                <label className="ov-chat__sr-only" htmlFor="detective-message">Votre réponse à Francis</label>
                <textarea
                    id="detective-message"
                    ref={inputRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onPaste={onPaste}
                    maxLength={MAX_LENGTH}
                    rows={2}
                    placeholder={result ? 'Interrogatoire terminé.' : 'Ta réponse (ou celle de ton IA)…'}
                    disabled={busy || result !== null}
                />
                <button type="submit" disabled={busy || result !== null || !draft.trim()}>Répondre</button>
            </form>
            <p className="ov-chat__disclaimer">Francis se trompe parfois. Verdict à titre de jeu uniquement. (min. {MIN_ANSWERS} réponses)</p>
        </section>
    )
}
