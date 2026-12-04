import './Blockchain.css'
import { useMemo, useState } from 'react'
import type { ChangeEvent, ReactElement } from 'react'
import { TimeTravel } from '../../../tools/timetravel/TimeTravel.tsx'
import { useContinueGate } from '../../../overlay/OverlayContext.tsx'
import { sha256 } from '../../../tools/crypto/sha256.ts'
import type { PageProps } from '../../types.ts'

const CONTINUE_DELAY_MS = 20_000

const FRANCIS_NOTE =
    "Modifiez le texte d'un bloc : toute la suite de la chaîne devient invalide. Puis cliquez sur « Re-miner la chaîne »."

const DIFFICULTY = '000'
const ZERO_HASH = '0'.repeat(64)

type Block = { data: string; nonce: number }

const hashBlock = (index: number, data: string, nonce: number, prev: string) =>
    sha256(`${index}|${data}|${nonce}|${prev}`)

function mine(index: number, data: string, prev: string): number {
    let nonce = 0
    while (!hashBlock(index, data, nonce, prev).startsWith(DIFFICULTY)) nonce++
    return nonce
}

const INITIAL_DATA = [
    'Bloc de genèse',
    'Alice paie 2 à Bob',
    'Bob paie 1 à Chloé',
    'Chloé paie 1 à Alice',
]

function buildChain(): Block[] {
    const blocks: Block[] = []
    let prev = ZERO_HASH
    INITIAL_DATA.forEach((data, i) => {
        const nonce = mine(i, data, prev)
        blocks.push({ data, nonce })
        prev = hashBlock(i, data, nonce, prev)
    })
    return blocks
}

type Computed = { prev: string; hash: string; valid: boolean }

function Hash({ value, full }: { value: string; full?: boolean }): ReactElement {
    const zeros = /^0*/.exec(value)?.[0].length ?? 0
    const shown = full ? value : `${value.slice(0, 14)}…`
    return (
        <span className="hash" title={value}>
      <span className="hash__zeros">{shown.slice(0, zeros)}</span>
            {shown.slice(zeros)}
    </span>
    )
}

export default function Blockchain({ active }: PageProps): ReactElement {
    const [revealed, setRevealed] = useState(false)
    const [blocks, setBlocks] = useState<Block[]>(buildChain)
    const [phrase, setPhrase] = useState('Bonjour 2009')

    useContinueGate(active, CONTINUE_DELAY_MS, FRANCIS_NOTE)

    const computed = useMemo<Computed[]>(() => {
        let prev = ZERO_HASH
        return blocks.map((b, i) => {
            const hash = hashBlock(i, b.data, b.nonce, prev)
            const result = { prev, hash, valid: hash.startsWith(DIFFICULTY) }
            prev = hash
            return result
        })
    }, [blocks])

    const firstBroken = computed.findIndex((c) => !c.valid)
    const intact = firstBroken === -1

    const phraseHash = useMemo(() => sha256(phrase), [phrase])

    const editBlock = (index: number, data: string) => {
        setBlocks((bs) => bs.map((b, i) => (i === index ? { ...b, data } : b)))
    }

    const remine = () => {
        setBlocks((bs) => {
            const next = [...bs]
            let prev = ZERO_HASH
            next.forEach((b, i) => {
                let hash = hashBlock(i, b.data, b.nonce, prev)
                if (!hash.startsWith(DIFFICULTY)) {
                    const nonce = mine(i, b.data, prev)
                    next[i] = { ...b, nonce }
                    hash = hashBlock(i, b.data, nonce, prev)
                }
                prev = hash
            })
            return next
        })
    }

    return (
        <div className={`bc${revealed ? ' is-revealed' : ''}`}>
            <TimeTravel
                from={2006}
                to={2009}
                title="Blockchain"
                active={active}
                onDone={() => setRevealed(true)}
                durationMs={2600}
                holdMs={1300}
            />

            <div className="bc__inner">
                <header className="bc__hero">
                    <p className="bc__year" aria-hidden="true">
                        2009
                    </p>
                    <div className="bc__intro">
                        <h2 className="bc__title">La blockchain</h2>
                        <p className="bc__lead">Un registre que personne ne peut réécrire seul.</p>
                        <p>
                            Le 31 octobre 2008, une personne ou un groupe se faisant appeler Satoshi Nakamoto
                            publie le principe de Bitcoin. Le 3 janvier 2009, le tout premier bloc, dit « bloc
                            de genèse », est créé. Il contient un titre du journal The Times de ce jour-là, ce
                            qui prouve qu'il n'a pas été fabriqué avant.
                        </p>
                        <p>
                            Le principe : un registre public, copié sur des milliers d'ordinateurs. Chaque bloc
                            est relié au précédent par son empreinte numérique, un hash. Changer le passé
                            obligerait à tout recalculer, ce qui rend la chaîne extrêmement difficile à
                            falsifier.
                        </p>
                    </div>
                </header>

                <section className="bc__panel bc__lab" aria-labelledby="lab-title">
                    <h3 id="lab-title" className="bc__panel-title">
                        Une empreinte unique
                    </h3>
                    <p className="bc__hint">
                        Écrivez une phrase. Son empreinte SHA-256 change du tout au tout dès qu'on modifie
                        une seule lettre.
                    </p>
                    <input
                        className="bc__input"
                        type="text"
                        value={phrase}
                        maxLength={80}
                        aria-label="Votre phrase"
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setPhrase(e.target.value)}
                    />
                    <p className="bc__digest" aria-live="polite">
                        <Hash value={phraseHash} full />
                    </p>
                </section>

                <section className="bc__chain-section" aria-labelledby="chain-title">
                    <div className="bc__chain-head">
                        <div>
                            <h3 id="chain-title" className="bc__panel-title">
                                Essayez de falsifier la chaîne
                            </h3>
                            <p className="bc__hint">
                                Modifiez les données d'un bloc. Tous les blocs suivants deviennent invalides.
                            </p>
                        </div>
                        <div className="bc__actions">
                            <p className={`bc__status${intact ? '' : ' is-broken'}`} aria-live="polite">
                                {intact
                                    ? 'La chaîne est intacte.'
                                    : `Chaîne rompue à partir du bloc ${firstBroken}.`}
                            </p>
                            <button type="button" className="bc__button" disabled={intact} onClick={remine}>
                                Re-miner la chaîne
                            </button>
                        </div>
                    </div>

                    <ol className="bc__chain">
                        {blocks.map((b, i) => {
                            const c = computed[i]
                            return (
                                <li key={i} className={`block${c.valid ? '' : ' is-broken'}`}>
                                    <div className="block__head">
                                        <span className="block__index">Bloc {i}</span>
                                        <span className="block__status">{c.valid ? 'Valide' : 'Invalide'}</span>
                                    </div>

                                    <label className="block__field">
                                        <span>Données</span>
                                        <input
                                            className="bc__input"
                                            type="text"
                                            value={b.data}
                                            maxLength={36}
                                            onChange={(e: ChangeEvent<HTMLInputElement>) => editBlock(i, e.target.value)}
                                        />
                                    </label>

                                    <dl className="block__facts">
                                        <div>
                                            <dt>Nonce</dt>
                                            <dd>{b.nonce}</dd>
                                        </div>
                                        <div>
                                            <dt>Hash précédent</dt>
                                            <dd>
                                                <Hash value={c.prev} />
                                            </dd>
                                        </div>
                                        <div>
                                            <dt>Hash</dt>
                                            <dd>
                                                <Hash value={c.hash} />
                                            </dd>
                                        </div>
                                    </dl>
                                </li>
                            )
                        })}
                    </ol>
                </section>
            </div>
        </div>
    )
}