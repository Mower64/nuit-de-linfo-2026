import './Overlay.css'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { useOverlay } from './OverlayContext.tsx'
import { FrancisChat } from './FrancisChat.tsx'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

const DEFAULT_NOTE =
    'Je suis Francis GarcIA, votre assistant IA. Posez-moi vos questions sur le musée !'

type Props = {
    onContinue: () => void
    hasNext: boolean
}

export function Overlay({ onContinue, hasNext }: Props): ReactElement {
    const { assistantVisible, hint, note, gate, dismissHint } = useOverlay()
    const [chatOpen, setChatOpen] = useState(false)
    const [readyFor, setReadyFor] = useState<number | null>(null)

    useEffect(() => {
        if (!gate) return
        const id = window.setTimeout(() => setReadyFor(gate.id), gate.delayMs)
        return () => window.clearTimeout(id)
    }, [gate])

    const ready = gate !== null && readyFor === gate.id

    const toggleChat = () => {
        dismissHint()
        setChatOpen((open) => !open)
    }

    return (
        <div className="ov" data-no-advance>
            {assistantVisible && (
                <div className={`ov-assistant${hint ? ' is-hinting' : ''}`}>
                    {chatOpen && (
                        <div className="ov-chat-anchor">
                            <FrancisChat />
                            {!hint && <span className="ov-chat-anchor__note">{note ?? DEFAULT_NOTE}</span>}
                        </div>
                    )}
                    {hint && !chatOpen && (
                        <div className="ov-hint" role="status">{hint}</div>
                    )}
                    <button
                        type="button"
                        className="ov-assistant__btn"
                        onClick={toggleChat}
                        aria-expanded={chatOpen}
                        aria-label={chatOpen ? 'Fermer la discussion avec Francis' : 'Discuter avec Francis GarcIA'}
                    >
                        <img src={asset('img/francis.png')} alt="" />
                    </button>
                </div>
            )}

            {hasNext && gate && (
                <button
                    key={gate.id}
                    type="button"
                    className={`ov-continue${ready ? ' is-ready' : ''}${assistantVisible ? '' : ' is-solo'}`}
                    disabled={!ready}
                    onClick={onContinue}
                >
                    <span className="ov-continue__fill" style={{ animationDuration: `${gate.delayMs}ms` }} />
                    <span className="ov-continue__label">Continuer</span>
                </button>
            )}
        </div>
    )
}
