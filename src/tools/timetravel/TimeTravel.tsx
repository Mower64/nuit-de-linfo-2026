import './TimeTravel.css'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactElement } from 'react'

type Props = {
    from: number
    to: number
    title: string
    kicker?: string
    active: boolean
    onDone: () => void
    durationMs?: number
    holdMs?: number
}

const START_DELAY_MS = 500
const TICK_PX = 22

const easeInOutCubic = (p: number) =>
    p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2

export function TimeTravel({
                               from,
                               to,
                               title,
                               kicker = 'Voyage dans le temps',
                               active,
                               onDone,
                               durationMs = 4200,
                               holdMs = 1500,
                           }: Props): ReactElement | null {
    const [year, setYear] = useState(from)
    const [progress, setProgress] = useState(0)
    const [speed, setSpeed] = useState(0)
    const [settled, setSettled] = useState(false)
    const [leaving, setLeaving] = useState(false)
    const [gone, setGone] = useState(false)
    const doneRef = useRef(onDone)

    useEffect(() => {
        doneRef.current = onDone
    }, [onDone])

    useEffect(() => {
        if (!active) return
        const timers: number[] = []
        let raf = 0

        const settle = () => {
            setYear(to)
            setProgress(1)
            setSpeed(0)
            setSettled(true)
            timers.push(
                window.setTimeout(() => {
                    setLeaving(true)
                    doneRef.current()
                    timers.push(window.setTimeout(() => setGone(true), 1100))
                }, holdMs),
            )
        }

        const cleanup = () => {
            cancelAnimationFrame(raf)
            timers.forEach((t) => window.clearTimeout(t))
        }

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            settle()
            return cleanup
        }

        const start = performance.now() + START_DELAY_MS
        let prevEased = 0
        const tick = (now: number) => {
            const p = Math.min(Math.max((now - start) / durationMs, 0), 1)
            const eased = easeInOutCubic(p)
            setYear(Math.round(from + (to - from) * eased))
            setProgress(eased)

            setSpeed(Math.min(1, Math.abs(eased - prevEased) / 0.012))
            prevEased = eased
            if (p < 1) raf = requestAnimationFrame(tick)
            else settle()
        }
        raf = requestAnimationFrame(tick)
        return cleanup
    }, [active, from, to, durationMs, holdMs])

    if (gone) return null

    const classes = ['tt', settled && 'is-settled', leaving && 'is-leaving']
        .filter(Boolean)
        .join(' ')

    const offset = -(to - from) * progress * TICK_PX

    return (
        <div
            className={classes}
            role="img"
            aria-label={`Voyage dans le temps jusqu'en ${to} : ${title}`}
            style={{ '--ruler-offset': `${offset}px`, '--tick': `${TICK_PX}px` } as CSSProperties}
        >
            <p className="tt__kicker">{kicker}</p>
            <div className="tt__year" style={{ filter: `blur(${(speed * 5).toFixed(1)}px)` }}>
                {year}
            </div>
            <div className="tt__ruler" aria-hidden="true" />
            <h2 className="tt__title">{title}</h2>
        </div>
    )
}