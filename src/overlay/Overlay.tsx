import './Overlay.css'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { useOverlay } from './OverlayContext.tsx'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

const DEFAULT_NOTE =
    'Je suis Francis GarcIA, votre assistant IA. Bientôt, vous pourrez me poser toutes vos questions !'

type Props = {
    onContinue: () => void
    hasNext: boolean
}

export function Overlay({ onContinue, hasNext }: Props): ReactElement {
    const { assistantVisible, hint, note, gate, dismissHint } = useOverlay()
    const [openAt, setOpenAt] = useState<number | null>(null)
    const [readyFor, setReadyFor] = useState<number | null>(null)

    useEffect(() => {
        if (!gate) return
        const id = window.setTimeout(() => setReadyFor(gate.id), gate.delayMs)
        return () => window.clearTimeout(id)
    }, [gate])

    const gateId = gate?.id ?? -1
    const ready = gate !== null && readyFor === gate.id

    const noteOpen = openAt === gateId

    const toggleNote = () => {
        dismissHint()
        setOpenAt(noteOpen ? null : gateId)
    }

    return (
        <div className="ov" data-no-advance>
            {assistantVisible && (
                <div className={`ov-assistant${hint ? ' is-hinting' : ''}`}>
                    {noteOpen && (
                        <div className="ov-note" role="status">
                            {note ?? DEFAULT_NOTE}
                        </div>
                    )}
                    {hint && !noteOpen && (
                        <div className="ov-hint" role="status">
                            {hint}
                        </div>
                    )}
                    <button
                        type="button"
                        className="ov-assistant__btn"
                        onClick={toggleNote}
                        aria-expanded={noteOpen}
                        aria-label="Francis GarcIA, assistant IA"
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