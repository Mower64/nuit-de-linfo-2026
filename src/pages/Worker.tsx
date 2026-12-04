import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { ComponentType, CSSProperties, LazyExoticComponent, ReactElement } from 'react'
import './Worker.css'
import type { PageProps } from './types.ts'
import { Overlay } from '../overlay/Overlay.tsx'
import { OverlayProvider } from '../overlay/OverlayContext.tsx'

const PAGES = [
    'hub',
    'cloud',
    'blockchain',
]

const TRANSITION_MS = 900

type PageModule = { default: ComponentType<PageProps> }

const loaders = import.meta.glob<PageModule>([
    './hub/Hub.tsx',
    './expeditions/*/*.tsx',
])

function pathOf(name: string): string {
    if (name === 'hub') return './hub/Hub.tsx'
    const file = name.charAt(0).toUpperCase() + name.slice(1)
    return `./expeditions/${name}/${file}.tsx`
}

// un composant lazy par page, créé une seule fois
const lazyPages = new Map<string, LazyExoticComponent<ComponentType<PageProps>>>()

function getPage(name: string) {
    const load = loaders[pathOf(name)]
    if (!load) return undefined
    let page = lazyPages.get(name)
    if (!page) {
        page = lazy(load)
        lazyPages.set(name, page)
    }
    return page
}

type Role = 'leaving' | 'active' | 'next'

export default function Worker(): ReactElement {
    const [current, setCurrent] = useState(0)
    const [leaving, setLeaving] = useState<number | null>(null)
    const busy = useRef(false)
    const timer = useRef<number | undefined>(undefined)

    useEffect(() => () => window.clearTimeout(timer.current), [])

    const goNext = useCallback(() => {
        if (busy.current || current >= PAGES.length - 1) return
        busy.current = true
        setLeaving(current)
        setCurrent(current + 1)
        timer.current = window.setTimeout(() => {
            setLeaving(null)
            busy.current = false
        }, TRANSITION_MS)
    }, [current])

    const mounted: { index: number; role: Role }[] = []
    if (leaving !== null) mounted.push({ index: leaving, role: 'leaving' })
    mounted.push({ index: current, role: 'active' })
    if (current + 1 < PAGES.length) mounted.push({ index: current + 1, role: 'next' })

    return (
        <OverlayProvider>
            <div
                className="worker"
                style={{ '--transition-ms': `${TRANSITION_MS}ms` } as CSSProperties}
            >
                {mounted.map(({ index, role }) => {
                    const name = PAGES[index]
                    const Page = getPage(name)
                    const isActive = role === 'active'
                    return (
                        <div
                            key={name}
                            className={`layer layer--${role}`}
                            inert={!isActive}
                            aria-hidden={!isActive}
                        >
                            <Suspense fallback={null}>
                                {Page ? (
                                    <Page active={isActive} onComplete={goNext} />
                                ) : (
                                    <p className="layer__error">
                                        Page introuvable : « {name} ». Fichier attendu : {pathOf(name)}
                                    </p>
                                )}
                            </Suspense>
                        </div>
                    )
                })}

                <Overlay onContinue={goNext} hasNext={current < PAGES.length - 1} />
            </div>
        </OverlayProvider>
    )
}