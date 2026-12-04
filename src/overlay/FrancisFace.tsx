import { useEffect, useRef } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import { EMOTION_BURST, EMOTION_IMAGE, IMAGE_FILE } from './emotion.ts'
import type { Emotion } from './emotion.ts'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

type Props = {
    emotion: Emotion
    thinking?: boolean
    /** Change à chaque réaction : rejoue l'animation et lance une nouvelle gerbe de particules. */
    burst?: number
    className?: string
}

const REACTIONS: Record<Emotion, Keyframe[]> = {
    neutre: [],
    content: [
        { transform: 'translateY(0) scale(1)' },
        { transform: 'translateY(-22%) scale(1.12) rotate(-6deg)', offset: 0.35 },
        { transform: 'translateY(0) scale(0.97) rotate(3deg)', offset: 0.65 },
        { transform: 'translateY(0) scale(1)' },
    ],
    venere: [
        { transform: 'translateX(0) rotate(0)' },
        { transform: 'translateX(-9%) rotate(-5deg)', offset: 0.12 },
        { transform: 'translateX(9%) rotate(5deg)', offset: 0.28 },
        { transform: 'translateX(-7%) rotate(-4deg)', offset: 0.44 },
        { transform: 'translateX(7%) rotate(4deg)', offset: 0.6 },
        { transform: 'translateX(-3%) rotate(-2deg)', offset: 0.8 },
        { transform: 'translateX(0) rotate(0)' },
    ],
    perplexe: [
        { transform: 'rotate(0)' },
        { transform: 'rotate(-14deg) translateY(-3%)', offset: 0.4 },
        { transform: 'rotate(10deg)', offset: 0.75 },
        { transform: 'rotate(0)' },
    ],
}

/** Tête de Francis : fondu enchaîné entre les images, animation de réaction et particules d'humeur. */
export function FrancisFace({ emotion, thinking = false, burst = 0, className = '' }: Props): ReactElement {
    const bodyRef = useRef<HTMLSpanElement>(null)
    const shown = EMOTION_IMAGE[emotion]

    useEffect(() => {
        if (burst === 0) return
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
        const keyframes = REACTIONS[emotion]
        if (!keyframes.length) return
        const animation = bodyRef.current?.animate(keyframes, {
            duration: emotion === 'venere' ? 650 : 700,
            easing: 'ease-out',
        })
        return () => animation?.cancel()
        // Seul `burst` doit relancer l'animation.
    }, [burst])

    const particles = EMOTION_BURST[emotion]

    return (
        <span className={`ff ff--${emotion}${thinking ? ' is-thinking' : ''} ${className}`.trim()}>
            <span className="ff__body" ref={bodyRef}>
                {(Object.keys(IMAGE_FILE) as (keyof typeof IMAGE_FILE)[]).map((name) => (
                    <img
                        key={name}
                        className={name === shown ? 'is-on' : undefined}
                        src={asset(IMAGE_FILE[name])}
                        alt=""
                        draggable={false}
                    />
                ))}
            </span>
            {burst > 0 && particles.length > 0 && (
                <span className="ff__burst" key={burst} aria-hidden="true">
                    {particles.map((symbol, n) => (
                        <i
                            key={n}
                            style={{
                                '--angle': `${-150 + (300 / Math.max(1, particles.length - 1)) * n}deg`,
                                '--delay': `${n * 45}ms`,
                                '--dist': `${46 + (n % 3) * 14}px`,
                            } as CSSProperties}
                        >
                            {symbol}
                        </i>
                    ))}
                </span>
            )}
            {emotion === 'perplexe' && <span className="ff__mark" aria-hidden="true">?</span>}
        </span>
    )
}
