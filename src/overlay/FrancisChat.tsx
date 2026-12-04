import './Overlay.css'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactElement } from 'react'

type ChatMessage = { role: 'user' | 'model'; text: string }

const GREETING: ChatMessage = {
    role: 'model',
    text: "Salut ! Francis GarcIA au clavier. Pose ta question : je connais les salles du musée, et je réponds avec un peu de bonne humeur et zéro câble RJ45 qui traîne.",
}

export function FrancisChat(): ReactElement {
    const [messages, setMessages] = useState<ChatMessage[]>([GREETING])
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const transcriptRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages, busy])

    const send = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const text = draft.trim()
        if (!text || busy) return

        const nextMessages = [...messages, { role: 'user' as const, text }]
        setMessages(nextMessages)
        setDraft('')
        setBusy(true)
        setError(null)

        try {
            const response = await fetch('/api/francis', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: nextMessages.slice(-10).map(({ role, text: content }) => ({ role, text: content })) }),
            })
            const payload = await response.json() as { reply?: string; error?: string }
            if (!response.ok || !payload.reply) throw new Error(payload.error ?? 'Francis ne répond pas pour le moment.')
            setMessages((current) => [...current, { role: 'model', text: payload.reply! }])
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Une erreur réseau a coupé la conversation.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className="ov-chat" role="dialog" aria-label="Discussion avec Francis" aria-modal="false">
            <header className="ov-chat__header">
                <img src={`${import.meta.env.BASE_URL}img/francis.png`} alt="" />
                <div><strong>Francis GarcIA</strong><span>Informaticien du musée · généralement compilé</span></div>
            </header>
            <div className="ov-chat__messages" ref={transcriptRef} aria-live="polite" aria-relevant="additions">
                {messages.map((message, index) => (
                    <p className={`ov-chat__message ov-chat__message--${message.role}`} key={`${index}-${message.role}`}>
                        {message.text}
                    </p>
                ))}
                {busy && <p className="ov-chat__typing">Francis analyse la requête…</p>}
            </div>
            {error && <p className="ov-chat__error" role="alert">{error}</p>}
            <form className="ov-chat__form" onSubmit={send}>
                <label className="ov-chat__sr-only" htmlFor="francis-message">Votre question à Francis</label>
                <input
                    id="francis-message"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={1500}
                    placeholder="Posez une question…"
                    autoComplete="off"
                    disabled={busy}
                />
                <button type="submit" disabled={busy || !draft.trim()} aria-label="Envoyer le message">Envoyer</button>
            </form>
            <p className="ov-chat__disclaimer">Francis peut se tromper. Ne partagez pas de données personnelles.</p>
        </section>
    )
}
