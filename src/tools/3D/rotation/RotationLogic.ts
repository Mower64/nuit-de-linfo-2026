import type { DragTarget, RotationDelta, RotationSource } from './types'

export type InertiaConfig = {
    sensitivity: number
    friction: number
    maxIdleMs: number
}

const DEFAULT_CONFIG: InertiaConfig = {
    sensitivity: 0.01,
    friction: 3,
    maxIdleMs: 80,
}

export class RotationLogic implements RotationSource, DragTarget {
    private config: InertiaConfig
    private velocity: RotationDelta = { yaw: 0, pitch: 0 }
    private pending: RotationDelta = { yaw: 0, pitch: 0 }
    private dragging = false

    constructor(config: Partial<InertiaConfig> = { }) {
        this.config = { ...DEFAULT_CONFIG, ...config }
    }

    start() {
        this.dragging = true
        this.velocity = { yaw: 0, pitch: 0 }
    }

    move(dxPx: number, dyPx: number, dt: number) {
        const yaw = dxPx * this.config.sensitivity
        const pitch = dyPx * this.config.sensitivity
        this.pending.yaw += yaw
        this.pending.pitch += pitch

        this.velocity = {
            yaw: yaw / dt,
            pitch: pitch / dt
        }
    }

    end(idleMs: number) {
        this.dragging = false

        if (idleMs > this.config.maxIdleMs) {
            this.velocity = {
                yaw: 0,
                pitch: 0
            }
        }
    }

    update(dt: number): RotationDelta {
        const delta = {
            yaw: this.pending.yaw,
            pitch: this.pending.pitch
        }

        this.pending = {
            yaw: 0,
            pitch: 0
        }

        if (!this.dragging) {
            delta.yaw += this.velocity.yaw * dt
            delta.pitch += this.velocity.pitch * dt

            const damping = Math.exp(-this.config.friction * dt)
            this.velocity.yaw *= damping
            this.velocity.pitch *= damping
        }

        return delta
    }
}