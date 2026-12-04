import './Overlay.css'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { useOverlay } from './OverlayContext.tsx'
import { FrancisChat } from './FrancisChat.tsx'
import { FrancisFace } from './FrancisFace.tsx'
import { DetectiveChat } from './DetectiveChat.tsx'

const DEFAULT_NOTE =
    'Je suis Francis GarcIA, votre assistant IA. Posez-moi vos questions sur le musée !'

type Props = {
    onContinue: () => void
    hasNext: boolean
}

export function Overlay({ onContinue, hasNext }: Props): ReactElement {
    const { assistantVisible, hint, note, gate, mood, dismissHint } = useOverlay()
    const [chatOpen, setChatOpen] = useState(false)
    const [detectiveOpen, setDetectiveOpen] = useState(false)
    const [readyFor, setReadyFor] = useState<number | null>(null)

    useEffect(() => {
        if (!gate) return
        const id = window.setTimeout(() => setReadyFor(gate.id), gate.delayMs)
        return () => window.clearTimeout(id)
    }, [gate])

    const ready = gate !== null && readyFor === gate.id

    const toggleChat = () => {
        dismissHint()
        setDetectiveOpen(false)
        setChatOpen((open) => !open)
    }

    const toggleDetective = () => {
        dismissHint()
        setChatOpen(false)
        setDetectiveOpen((open) => !open)
    }

    return (
        <div className="ov" data-no-advance>
            {assistantVisible && (
                <div className={`ov-assistant${hint ? ' is-hinting' : ''}`}>
                    <div className="ov-chat-anchor" hidden={!chatOpen}>
                        <FrancisChat open={chatOpen} onClose={() => setChatOpen(false)} />
                        {!hint && <span className="ov-chat-anchor__note">{note ?? DEFAULT_NOTE}</span>}
                    </div>
                    <div className="ov-chat-anchor" hidden={!detectiveOpen}>
                        <DetectiveChat open={detectiveOpen} onClose={() => setDetectiveOpen(false)} />
                    </div>
                    {hint && !chatOpen && !detectiveOpen && (
                        <div className="ov-hint" role="status">{hint}</div>
                    )}
                    <button
                        type="button"
                        className="ov-detective__btn"
                        onClick={toggleDetective}
                        aria-expanded={detectiveOpen}
                        aria-label={detectiveOpen ? "Quitter l'interrogatoire" : 'Passer un interrogatoire : démasquer une IA'}
                    >
                        🕵️
                    </button>
                    <button
                        type="button"
                        className={`ov-assistant__btn mood-${mood.thinking ? 'thinking' : mood.emotion}`}
                        onClick={toggleChat}
                        aria-expanded={chatOpen}
                        aria-label={chatOpen ? 'Fermer la discussion avec Francis' : 'Discuter avec Francis GarcIA'}
                    >
                        <FrancisFace emotion={mood.emotion} thinking={mood.thinking} burst={mood.burst} />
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
