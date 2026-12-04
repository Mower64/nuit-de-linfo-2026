import './Overlay.css'
import { createElement, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactElement, ReactNode } from 'react'

type ChatMessage = { role: 'user' | 'model'; text: string }

const GREETING: ChatMessage = {
    role: 'model',
    text: "Salut ! Francis GarcIA au clavier. Pose ta question : je connais les salles du musée, et je réponds avec un peu de bonne humeur et zéro câble RJ45 qui traîne.",
}

function inlineMarkdown(text: string): ReactNode[] {
    const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
    return text.split(pattern).filter(Boolean).map((part, index) => {
        if (part.startsWith('**') || part.startsWith('__')) return <strong key={index}>{part.slice(2, -2)}</strong>
        if (part.startsWith('~~')) return <del key={index}>{part.slice(2, -2)}</del>
        if (part.startsWith('*') || part.startsWith('_')) return <em key={index}>{part.slice(1, -1)}</em>
        if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        if (link) {
            try {
                const url = new URL(link[2])
                if (url.protocol === 'https:' || url.protocol === 'http:') {
                    return <a key={index} href={url.href} target="_blank" rel="noreferrer">{link[1]}</a>
                }
            } catch { /* Invalid links are displayed as plain text. */ }
        }
        return part
    })
}

function renderMarkdown(markdown: string): ReactNode[] {
    const lines = markdown.replace(/\r/g, '').split('\n')
    const blocks: ReactNode[] = []
    let index = 0
    let key = 0

    while (index < lines.length) {
        const line = lines[index]
        if (!line.trim()) { index++; continue }

        if (line.trim().startsWith('```')) {
            index++
            const code: string[] = []
            while (index < lines.length && !lines[index].trim().startsWith('```')) code.push(lines[index++])
            if (index < lines.length) index++
            blocks.push(<pre key={key++}><code>{code.join('\n')}</code></pre>)
            continue
        }

        const heading = /^(#{1,6})\s+(.+)$/.exec(line)
        if (heading) {
            const level = heading[1].length
            blocks.push(createElement(`h${level}`, { key: key++ }, inlineMarkdown(heading[2])))
            index++
            continue
        }
        if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) {
            blocks.push(<hr key={key++} />)
            index++
            continue
        }
        if (/^\s*>/.test(line)) {
            const quote: string[] = []
            while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''))
            blocks.push(<blockquote key={key++}>{renderMarkdown(quote.join('\n'))}</blockquote>)
            continue
        }
        if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
            const ordered = /^\s*\d+[.)]\s+/.test(line)
            const items: ReactNode[] = []
            const listPattern = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/
            while (index < lines.length && listPattern.test(lines[index])) {
                items.push(<li key={items.length}>{inlineMarkdown(lines[index++].replace(listPattern, ''))}</li>)
            }
            blocks.push(ordered ? <ol key={key++}>{items}</ol> : <ul key={key++}>{items}</ul>)
            continue
        }

        const paragraph = [line.trim()]
        index++
        while (index < lines.length && lines[index].trim() &&
            !/^(#{1,6}\s|\s*>|\s*[-*+]\s+|\s*\d+[.)]\s+|\s*```)/.test(lines[index]) &&
            !/^\s*(---+|___+|\*\*\*+)\s*$/.test(lines[index])) {
            paragraph.push(lines[index++].trim())
        }
        blocks.push(<p key={key++}>{inlineMarkdown(paragraph.join(' '))}</p>)
    }
    return blocks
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
            // BASE_URL keeps the API path under the deployed subdirectory (e.g. /~user/MuseeRuse/).
            const apiUrl = new URL(`${import.meta.env.BASE_URL}api/francis.php`, window.location.href)
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: nextMessages.slice(-10).map(({ role, text: content }) => ({ role, text: content })) }),
            })
            const contentType = response.headers.get('content-type') ?? ''
            if (!contentType.includes('application/json')) {
                throw new Error(`L'API Francis ne renvoie pas de JSON (HTTP ${response.status}). Elle n'est probablement pas déployée ou son URL est incorrecte.`)
            }
            const payload = await response.json() as { reply?: string; error?: string }
            if (!response.ok || !payload.reply) throw new Error(payload.error ?? `Francis ne répond pas pour le moment (HTTP ${response.status}).`)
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
                    <div className={`ov-chat__message ov-chat__message--${message.role}`} key={`${index}-${message.role}`}>
                        {renderMarkdown(message.text)}
                    </div>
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
