import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useDragGesture } from './useDragGesture'
import type { DragTarget, PositionSource } from './types'

type Props = {
    body: DragTarget & PositionSource
    size?: number
    children: ReactNode
}

export function FloatingWindow({ body, size = 220, children }: Props) {
    const ref = useRef<HTMLDivElement>(null)
    const handlers = useDragGesture(body)

    useEffect(() => {
        const applyBounds = () =>
            body.setBounds({
                minX: 0,
                minY: 0,
                maxX: document.documentElement.clientWidth - size,
                maxY: window.innerHeight - size,
            })
        applyBounds()
        window.addEventListener('resize', applyBounds)

        let raf = 0
        let prev = performance.now()
        const tick = (now: number) => {
            const dt = Math.min((now - prev) / 1000, 0.05)
            prev = now
            const { x, y } = body.update(dt)
            if (ref.current) {
                ref.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
            }
            raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)

        return () => {
            cancelAnimationFrame(raf)
            window.removeEventListener('resize', applyBounds)
        }
    }, [body, size])

    return (
        <div
            ref={ref}
            {...handlers}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: size,
                height: size,
                zIndex: 1000,
                cursor: 'grab',
                touchAction: 'none',
                userSelect: 'none',
            }}
        >
            {children}
        </div>
    )
}