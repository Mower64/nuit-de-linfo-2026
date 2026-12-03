import { useGLTF } from '@react-three/drei'
import type { ThreeElements } from '@react-three/fiber'

type ModelProps = ThreeElements['group'] & {
    src: string,
    props?: ThreeElements['group']
}

export function Model({ src, ...props }: ModelProps) {
    const { scene } = useGLTF(src)
    return (
        <group {...props}>
            <primitive object={scene.clone()} />
        </group>
    )
}