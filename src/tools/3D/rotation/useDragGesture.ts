import { useRef } from 'react'
import type { PointerEvent } from 'react'
import type { DragTarget } from './types'

type Sample = { x: number; y: number; t: number }
const MIN_DT = 1 / 240

export function useDragGesture(target: DragTarget) {
    const last = useRef<Sample | null>(null)

    const onPointerDown = (e: PointerEvent<HTMLElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        last.current = { x: e.clientX, y: e.clientY, t: performance.now() }
        target.start()
    }

    const onPointerMove = (e: PointerEvent<HTMLElement>) => {
        const prev = last.current
        if (!prev) return

        const now = performance.now()
        const dt = Math.max((now - prev.t) / 1000, MIN_DT)

        target.move(e.clientX - prev.x, e.clientY - prev.y, dt)
        last.current = { x: e.clientX, y: e.clientY, t: now }
    }

    const onPointerUp = () => {
        const prev = last.current

        if (!prev) return

        last.current = null
        target.end(performance.now() - prev.t)
    }

    return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
}