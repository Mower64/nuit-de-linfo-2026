import type { MotionSource, RotationDelta, RotationSource } from './types'

export class RollRotation implements RotationSource {
    private motion: MotionSource
    private radPerPx: number

    constructor(motion: MotionSource, radPerPx = 0.012) {
        this.motion = motion
        this.radPerPx = radPerPx
    }

    update(dt: number): RotationDelta {
        const { x, y } = this.motion.velocity
        return {
            yaw: x * dt * this.radPerPx,
            pitch: y * dt * this.radPerPx,
        }
    }
}