import './Cloud.css'
import { useState } from 'react'
import type { ChangeEvent, CSSProperties, ReactElement } from 'react'
import { TimeTravel } from '../../../tools/timetravel/TimeTravel.tsx'
import { useContinueGate } from '../../../overlay/OverlayContext.tsx'
import type { PageProps } from '../../types.ts'

const CONTINUE_DELAY_MS = 20_000

const FRANCIS_NOTE =
    'Touchez les points lumineux sur le tableau, puis essayez la borne interactive.'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

type Hotspot = { id: string; x: number; y: number; title: string; text: string }

const HOTSPOTS: Hotspot[] = [
    {
        id: 'code',
        x: 38,
        y: 28,
        title: 'Le code',
        text: "Avec le cloud, un développeur n'installe plus rien : il appelle un service par quelques lignes de code, ce qu'on appelle une API.",
    },
    {
        id: 'serveur',
        x: 70,
        y: 52,
        title: 'Le serveur',
        text: "Une machine puissante rangée dans un centre de données. Avant 2006, il fallait acheter la sienne. Désormais, on la loue pour quelques centimes de l'heure.",
    },
    {
        id: 'nuage',
        x: 27,
        y: 76,
        title: 'Le nuage',
        text: "Sur les schémas de réseaux, un nuage représentait Internet. En août 2006, Eric Schmidt, patron de Google, emploie l'expression « cloud computing » en public.",
    },
]

const VISITORS = [10, 100, 1_000, 10_000, 100_000, 1_000_000]
const VISITORS_PER_SERVER = 2_000
const PRICE_PER_SERVER_HOUR = 0.1
const POOL = 20

const number = new Intl.NumberFormat('fr-FR')
const money = (value: number) => `${value.toFixed(2).replace('.', ',')} $`

export default function Cloud({ active }: PageProps): ReactElement {
    const [revealed, setRevealed] = useState(false)
    const [selected, setSelected] = useState<string | null>(null)
    const [level, setLevel] = useState(1)

    useContinueGate(active, CONTINUE_DELAY_MS, FRANCIS_NOTE)

    const hotspot = HOTSPOTS.find((h) => h.id === selected) ?? null

    const visitors = VISITORS[level]
    const servers = Math.max(1, Math.ceil(visitors / VISITORS_PER_SERVER))
    const peakServers = Math.ceil(VISITORS[VISITORS.length - 1] / VISITORS_PER_SERVER)

    return (
        <div className={`cloud${revealed ? ' is-revealed' : ''}`}>
            <TimeTravel
                from={2046}
                to={2006}
                title="Cloud Computing"
                active={active}
                onDone={() => setRevealed(true)}
            />

            <section className="room" aria-label="Salle du musée">
                <div className="room__stage">
                    <img className="room__bg" src={asset('museum/cloud-bg.jpeg')} alt="" />

                    <div className="painting">
                        <img
                            className="painting__img"
                            src={asset('img/tableau-cloud.png')}
                            alt="Tableau : Cloud Computing"
                        />
                        {HOTSPOTS.map((h, n) => (
                            <button
                                key={h.id}
                                type="button"
                                className={`hotspot${selected === h.id ? ' is-selected' : ''}`}
                                style={{ left: `${h.x}%`, top: `${h.y}%`, '--n': n } as CSSProperties}
                                aria-label={`En savoir plus : ${h.title}`}
                                aria-pressed={selected === h.id}
                                onClick={() => setSelected(selected === h.id ? null : h.id)}
                            />
                        ))}
                    </div>
                </div>
            </section>

            <aside className="cartel" aria-label="Cartel de l'œuvre">
                <h2 className="cartel__title">Cloud Computing</h2>
                <p className="cartel__date">2006</p>
                <p className="cartel__tech">Serveurs, câbles et nuages. Collection du Musée Rusé.</p>
                <p className="cartel__text">
                    En 2006, Amazon ouvre au public le stockage (S3) puis le calcul à la demande (EC2).
                    Pour la première fois, on loue de la puissance informatique à l'heure, sans acheter la
                    moindre machine.
                </p>
                <div className="cartel__detail" aria-live="polite">
                    <p className="cartel__detail-title">{hotspot ? hotspot.title : 'Regardez de plus près'}</p>
                    <p>{hotspot ? hotspot.text : 'Touchez les points lumineux du tableau.'}</p>
                </div>
            </aside>

            <section className="kiosk" aria-label="Borne interactive : l'élasticité du cloud">
                <div className="kiosk__head">
                    <label htmlFor="visitors" className="kiosk__question">
                        Combien de visiteurs sur votre site ?
                    </label>
                    <output className="kiosk__value" htmlFor="visitors">
                        {number.format(visitors)}
                    </output>
                </div>

                <input
                    id="visitors"
                    className="kiosk__range"
                    type="range"
                    min={0}
                    max={VISITORS.length - 1}
                    step={1}
                    value={level}
                    aria-valuetext={`${number.format(visitors)} visiteurs`}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setLevel(Number(e.target.value))}
                />

                <div className="kiosk__body">
                    <div className="kiosk__servers" aria-hidden="true">
                        {Array.from({ length: POOL }, (_, i) => (
                            <span
                                key={i}
                                className={`kiosk__cell${i < servers ? ' is-on' : ''}`}
                                style={{ '--i': i } as CSSProperties}
                            />
                        ))}
                    </div>

                    <dl className="kiosk__stats">
                        <div>
                            <dt>Avec le cloud</dt>
                            <dd>
                                {number.format(servers)} {servers > 1 ? 'serveurs loués' : 'serveur loué'},{' '}
                                {money(servers * PRICE_PER_SERVER_HOUR)} de l'heure
                            </dd>
                        </div>
                        <div>
                            <dt>Sans le cloud</dt>
                            <dd>{number.format(peakServers)} serveurs achetés pour le pic, même la nuit</dd>
                        </div>
                    </dl>
                </div>

                <p className="kiosk__note">
                    Hypothèses : 1 serveur pour 2 000 visiteurs. Prix de lancement d'EC2 en 2006 :
                    0,10 $ de l'heure.
                </p>
            </section>
        </div>
    )
}