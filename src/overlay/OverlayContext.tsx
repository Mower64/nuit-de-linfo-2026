import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

export type Gate = { id: number; delayMs: number }

type OverlayState = {
    assistantVisible: boolean
    hint: string | null
    note: string | null
    gate: Gate | null
}

type OverlayApi = OverlayState & {
    showAssistant: (hint?: string) => void
    dismissHint: () => void
    setNote: (note: string | null) => void
    armContinue: (delayMs: number) => void
    disarmContinue: () => void
}

const OverlayContext = createContext<OverlayApi | null>(null)

export function OverlayProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<OverlayState>({
        assistantVisible: false,
        hint: null,
        note: null,
        gate: null,
    })
    const nextId = useRef(0)

    const showAssistant = useCallback((hint?: string) => {
        setState((s) => ({ ...s, assistantVisible: true, hint: hint ?? s.hint }))
    }, [])

    const dismissHint = useCallback(() => {
        setState((s) => ({ ...s, hint: null }))
    }, [])

    const setNote = useCallback((note: string | null) => {
        setState((s) => ({ ...s, note }))
    }, [])

    const armContinue = useCallback((delayMs: number) => {
        const id = ++nextId.current
        setState((s) => ({ ...s, hint: null, gate: { id, delayMs } }))
    }, [])

    const disarmContinue = useCallback(() => {
        setState((s) => ({ ...s, gate: null }))
    }, [])

    const value = useMemo<OverlayApi>(
        () => ({ ...state, showAssistant, dismissHint, setNote, armContinue, disarmContinue }),
        [state, showAssistant, dismissHint, setNote, armContinue, disarmContinue],
    )

    return <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>
}

export function useOverlay(): OverlayApi {
    const ctx = useContext(OverlayContext)
    if (!ctx) throw new Error('useOverlay doit être utilisé dans <OverlayProvider>')
    return ctx
}

export function useContinueGate(active: boolean, delayMs: number, note?: string) {
    const { armContinue, disarmContinue, setNote } = useOverlay()

    useEffect(() => {
        if (!active) return
        armContinue(delayMs)
        setNote(note ?? null)
        return () => {
            disarmContinue()
            setNote(null)
        }
    }, [active, delayMs, note, armContinue, disarmContinue, setNote])
}