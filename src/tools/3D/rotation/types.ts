export type RotationDelta = { yaw: number; pitch: number }

export interface RotationSource {
    update(dt: number): RotationDelta
}


export interface DragTarget {
    start(): void
    move(dxPx: number, dyPx: number, dt: number): void
    end(idleMs: number): void
}


export type Vec2 = { x: number; y: number }

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number }

export interface MotionSource {
    readonly velocity: Vec2
}

export interface PositionSource {
    update(dt: number): Vec2
    setBounds(bounds: Bounds): void
}