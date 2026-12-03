import { useRef } from 'react'
import type { ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Euler, Quaternion } from 'three'
import type { Group } from 'three'
import type { RotationSource } from './types'

const euler = new Euler()
const quat = new Quaternion()

type Props = { source: RotationSource; children: ReactNode }

export function Rotating({ source, children }: Props) {
    const ref = useRef<Group>(null)

    useFrame((_, dt) => {
        const group = ref.current
        if (!group) return
        const { yaw, pitch } = source.update(dt)
        if (yaw === 0 && pitch === 0) return

        group.quaternion.premultiply(quat.setFromEuler(euler.set(pitch, yaw, 0)))
    })

    return <group ref={ref}>{children}</group>
}