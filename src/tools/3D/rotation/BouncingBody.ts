import type { Bounds, DragTarget, MotionSource, PositionSource, Vec2 } from './types'

export type BodyConfig = {
    friction: number
    restitution: number
    maxSpeed: number
    stopSpeed: number
    releaseIdle: number
}

const DEFAULT_CONFIG: BodyConfig = {
    friction: 1.2,
    restitution: 0.75,
    maxSpeed: 4000,
    stopSpeed: 8,
    releaseIdle: 0.08,
}

function clamp(v: number, min: number, max: number) {
    return Math.min(Math.max(v, min), max)
}


function bounce(pos: number, vel: number, min: number, max: number, restitution: number) {
    if (pos < min) return { pos: min, vel: Math.abs(vel) * restitution }
    if (pos > max) return { pos: max, vel: -Math.abs(vel) * restitution }

    return { pos, vel }
}

export class BouncingBody implements DragTarget, PositionSource, MotionSource {
    velocity: Vec2 = { x: 0, y: 0 }
    private position: Vec2
    private bounds: Bounds = { minX: 0, minY: 0, maxX: Infinity, maxY: Infinity }
    private config: BodyConfig
    private dragging = false
    private idle = 0

    constructor(start: Vec2, config: Partial<BodyConfig> = {}) {
        this.position = { ...start }
        this.config = { ...DEFAULT_CONFIG, ...config }
    }

    setBounds(bounds: Bounds) {
        this.bounds = bounds
        this.position = this.clampPosition(this.position)
    }

    start() {
        this.dragging = true
        this.velocity = { x: 0, y: 0 }
        this.idle = 0
    }

    move(dxPx: number, dyPx: number, dt: number) {
        this.position = this.clampPosition({
            x: this.position.x + dxPx,
            y: this.position.y + dyPx,
        })

        const { maxSpeed } = this.config
        const vx = clamp(dxPx / dt, -maxSpeed, maxSpeed)
        const vy = clamp(dyPx / dt, -maxSpeed, maxSpeed)
        this.velocity = {
            x: 0.6 * vx + 0.4 * this.velocity.x,
            y: 0.6 * vy + 0.4 * this.velocity.y,
        }
        this.idle = 0
    }

    end() {
        this.dragging = false
    }

    update(dt: number): Vec2 {
        if (this.dragging) {
            this.idle += dt
            if (this.idle > this.config.releaseIdle) this.velocity = { x: 0, y: 0 }
            return this.position
        }

        const { friction, restitution, stopSpeed } = this.config
        const damping = Math.exp(-friction * dt)
        let vx = this.velocity.x * damping
        let vy = this.velocity.y * damping
        if (Math.hypot(vx, vy) < stopSpeed) {
            vx = 0
            vy = 0
        }

        const { minX, maxX, minY, maxY } = this.bounds
        const bx = bounce(this.position.x + vx * dt, vx, minX, maxX, restitution)
        const by = bounce(this.position.y + vy * dt, vy, minY, maxY, restitution)

        this.position = { x: bx.pos, y: by.pos }
        this.velocity = { x: bx.vel, y: by.vel }
        return this.position
    }

    private clampPosition(p: Vec2): Vec2 {
        const { minX, maxX, minY, maxY } = this.bounds
        return { x: clamp(p.x, minX, maxX), y: clamp(p.y, minY, maxY) }
    }
}