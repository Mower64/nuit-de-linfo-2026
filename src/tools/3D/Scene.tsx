import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, Center } from '@react-three/drei'
import { Model } from './Model'
import { FloatingWindow } from './rotation/FloatingWindow'
import { Rotating } from './rotation/Rotating'
import { BouncingBody } from './rotation/BouncingBody'
import { RollRotation } from './rotation/RollRotation'

export default function Scene() {
    const [body] = useState(() => new BouncingBody({ x: 100, y: 100 }))
    const [rotation] = useState(() => new RollRotation(body))

    return (
        <FloatingWindow body={body} size={220}>
            <Canvas camera={{ position: [0, 3, 4], fov: 50 }}>
                <ambientLight intensity={0.5} />
                <directionalLight position={[5, 5, 5]} intensity={1} />
                <Suspense fallback={null}>
                    <Rotating source={rotation}>
                        <Center>
                            <Model src="models/cube_malo.glb" />
                        </Center>
                    </Rotating>
                    <Environment preset="city" />
                </Suspense>
            </Canvas>
        </FloatingWindow>
    )
}