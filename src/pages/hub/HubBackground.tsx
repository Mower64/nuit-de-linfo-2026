import type { ReactElement } from 'react'

export function HubBackground(): ReactElement {
    const url = `${import.meta.env.BASE_URL}museum/museum.png`

    return (
        <div className="hub-bg" aria-hidden="true">
            <div className="hub-bg__image" style={{ backgroundImage: `url(${url})` }} />
            <div className="hub-bg__veil" />
        </div>
    )
}