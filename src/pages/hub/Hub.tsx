import './Hub.css'
import { useCallback, useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { HubBackground } from './HubBackground.tsx'
import type { PageProps } from '../types.ts'

type Line = { text: string; hero?: boolean; reveals?: 'guide' | 'assistant' }

const LINES: Line[] = [
    { text: 'Bienvenue au Musée Rusé©', hero: true },
    { text: 'Vous allez découvrir les majeures avancées technologiques depuis 2006.' },
    {
        text: 'Notre guide SOUPEDEVER Michel va vous accompagner lors de votre visite.',
        reveals: 'guide',
    },
    {
        text: 'Et enfin, si vous avez des questions, notre assistant IA Francis GarcIA sera toujours là.',
        reveals: 'assistant',
    },
]

const LAST = LINES.length - 1
const GUIDE_STEP = LINES.findIndex((l) => l.reveals === 'guide')
const ASSISTANT_STEP = LINES.findIndex((l) => l.reveals === 'assistant')

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`


function isExcluded(target: EventTarget | null): boolean {
    return target instanceof Element && target.closest('[data-no-advance]') !== null
}

type HubProps = PageProps & {
    onAssistantClick?: () => void
}

export default function Hub({ onComplete, active, onAssistantClick }: HubProps): ReactElement {
    const [step, setStep] = useState(0)
    const [ready, setReady] = useState(false)
    const [hintDismissed, setHintDismissed] = useState(false)

    useEffect(() => {
        if (!active) return
        const id = requestAnimationFrame(() => setReady(true))
        return () => cancelAnimationFrame(id)
    }, [active])

    const advance = useCallback(() => {
        if (step < LAST) setStep(step + 1)
        else onComplete()
    }, [step, onComplete])

    useEffect(() => {
        if (!active) return
        const onKey = (e: KeyboardEvent) => {
            if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
            if (isExcluded(e.target)) return
            advance()
        }
        const onPointer = (e: PointerEvent) => {
            if (isExcluded(e.target)) return
            advance()
        }
        window.addEventListener('keydown', onKey)
        window.addEventListener('pointerdown', onPointer)
        return () => {
            window.removeEventListener('keydown', onKey)
            window.removeEventListener('pointerdown', onPointer)
        }
    }, [active, advance])

    const guideVisible = ready && step >= GUIDE_STEP
    const assistantVisible = ready && step >= ASSISTANT_STEP
    const hintVisible = step === ASSISTANT_STEP && !hintDismissed

    const handleAssistant = () => {
        setHintDismissed(true)
        onAssistantClick?.()
    }

    return (
        <div className="hub">
            <HubBackground />

            <ol className="hub__progress" aria-label={`Étape ${step + 1} sur ${LINES.length}`}>
                {LINES.map((line, i) => (
                    <li key={line.text} className={i <= step ? 'is-done' : ''} />
                ))}
            </ol>

            <main className="hub__stage">
                <div className="hub__texts">
                    {LINES.map((line, i) => {
                        const visible = ready && i <= step
                        const past = i < step
                        const Tag = line.hero ? 'h1' : 'p'
                        const classes = [
                            'line',
                            line.hero && 'line--hero',
                            visible && 'is-visible',
                            past && 'is-past',
                        ]
                            .filter(Boolean)
                            .join(' ')
                        return (
                            <div key={line.text} className={classes} aria-hidden={!visible}>
                                <div className="line__inner">
                                    <Tag>{line.text}</Tag>
                                </div>
                            </div>
                        )
                    })}
                </div>

                <div
                    className={`hub__guide${guideVisible ? ' is-visible' : ''}`}
                    aria-hidden={!guideVisible}
                >
                    <img src={asset('img/guide.png')} alt="Michel SOUPEDEVER, votre guide" />
                </div>
            </main>

            <p className="hub__prompt">
                {step === LAST
                    ? 'Appuyez sur une touche pour commencer la visite'
                    : 'Appuyez sur une touche ou cliquez pour continuer'}
            </p>

            <footer className="hub__footer" id="intro_mini_footer">
        <span className="hub__brand">
          <span className="hub__mark" aria-hidden="true" />
          Musée Rusé©
        </span>
                <span className="hub__edition">Build du 4 décembre 2046</span>
            </footer>

            {assistantVisible && (
                <div className={`assistant${hintVisible ? ' is-hinting' : ''}`} data-no-advance>
                    {hintVisible && (
                        <div className="assistant__hint" role="status">
                            Une question ? Cliquez sur Francis.
                        </div>
                    )}
                    <button
                        type="button"
                        className="assistant__btn"
                        onClick={handleAssistant}
                        aria-label="Poser une question à Francis GarcIA"
                    >
                        <img src={asset('img/francis.png')} alt="" />
                    </button>
                </div>
            )}
        </div>
    )
}