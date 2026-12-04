import { createElement, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'

/**
 * Mini moteur Markdown pour le chat : tout passe par React (donc échappé), aucun HTML brut,
 * liens limités à http(s), images jamais chargées (on affiche seulement leur texte).
 */

const ESCAPABLE = '\\`*_{}[]()#+-.!~|>'
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const FENCE = /^\s*(```+|~~~+)\s*([\w+#.-]*)[^\n]*$/
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/
const HEADING = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch)

/** Cherche le délimiteur fermant d'un passage en gras/italique/barré. */
function findClosing(src: string, from: number, delim: string): number {
    let index = src.indexOf(delim, from)
    while (index !== -1) {
        const before = src[index - 1]
        const after = src[index + delim.length]
        const spaced = !before || /\s/.test(before)
        const escaped = before === '\\'
        const nested = delim.length === 1 && (after === delim || before === delim)
        const intraword = delim === '_' && isWordChar(after)
        if (index > from && !spaced && !escaped && !nested && !intraword) {
            // ***gras italique*** : on aligne la fermeture sur la fin de la série de signes.
            let end = index
            if (delim.length === 2) while (src[end + 2] === delim[0]) end++
            return end
        }
        index = src.indexOf(delim, index + (nested ? 2 : 1))
    }
    return -1
}

/** Cherche la fin d'un groupe équilibré ([...] ou (...)) à partir de `start` (le caractère ouvrant). */
function findBalanced(src: string, start: number, open: string, close: string): number {
    let depth = 0
    for (let i = start; i < src.length; i++) {
        const ch = src[i]
        if (ch === '\\') { i++; continue }
        if (ch === open) depth++
        else if (ch === close && --depth === 0) return i
    }
    return -1
}

function safeUrl(raw: string): string | null {
    try {
        const url = new URL(raw.trim())
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
    } catch {
        return null
    }
}

function parseInline(src: string, keyPrefix: string): ReactNode[] {
    const out: ReactNode[] = []
    let buffer = ''
    let i = 0
    let counter = 0
    const nextKey = () => `${keyPrefix}.${counter++}`
    const flush = () => {
        if (buffer) { out.push(buffer); buffer = '' }
    }
    const push = (node: ReactNode) => { flush(); out.push(node) }

    while (i < src.length) {
        const ch = src[i]
        const rest = src[i + 1]

        // Échappement : \* \_ \` ...
        if (ch === '\\' && rest !== undefined) {
            if (rest === '\n') { push(<br key={nextKey()} />); i += 2; continue }
            if (ESCAPABLE.includes(rest)) { buffer += rest; i += 2; continue }
        }

        if (ch === '\n') { push(<br key={nextKey()} />); i++; continue }

        // `code` (1 à plusieurs backticks)
        if (ch === '`') {
            let run = 1
            while (src[i + run] === '`') run++
            const fence = '`'.repeat(run)
            const end = src.indexOf(fence, i + run)
            if (end !== -1) {
                push(<code key={nextKey()}>{src.slice(i + run, end).replace(/^ (.*) $/s, '$1')}</code>)
                i = end + run
                continue
            }
            buffer += fence
            i += run
            continue
        }

        // ![alt](url) : jamais d'image chargée, on garde juste le texte alternatif
        // [texte](url) : lien http(s) uniquement
        const isImage = ch === '!' && rest === '['
        if (ch === '[' || isImage) {
            const open = isImage ? i + 1 : i
            const labelEnd = findBalanced(src, open, '[', ']')
            if (labelEnd !== -1 && src[labelEnd + 1] === '(') {
                const urlEnd = findBalanced(src, labelEnd + 1, '(', ')')
                if (urlEnd !== -1) {
                    const label = src.slice(open + 1, labelEnd)
                    const target = src.slice(labelEnd + 2, urlEnd).trim().split(/\s+/)[0]?.replace(/^<|>$/g, '') ?? ''
                    if (isImage) {
                        push(<em key={nextKey()}>{label || 'image'}</em>)
                        i = urlEnd + 1
                        continue
                    }
                    const href = safeUrl(target)
                    if (href && label.trim()) {
                        const key = nextKey()
                        push(<a key={key} href={href} target="_blank" rel="noopener noreferrer nofollow">{parseInline(label, key)}</a>)
                        i = urlEnd + 1
                        continue
                    }
                }
            }
        }

        // URL nue
        if ((ch === 'h' || ch === 'H') && !isWordChar(src[i - 1])) {
            const match = /^https?:\/\/[^\s<>]+/i.exec(src.slice(i))
            if (match) {
                const trimmed = match[0].replace(/[.,;:!?'"»)\]]+$/, '')
                const href = safeUrl(trimmed)
                if (href) {
                    push(<a key={nextKey()} href={href} target="_blank" rel="noopener noreferrer nofollow">{trimmed}</a>)
                    i += trimmed.length
                    continue
                }
            }
        }

        // **gras**, __gras__, ~~barré~~, *italique*, _italique_
        if (ch === '*' || ch === '_' || ch === '~') {
            const double = rest === ch
            const delim = double ? ch + ch : ch
            const after = src[i + delim.length]
            const canOpen = after !== undefined && !/\s/.test(after) && (ch !== '_' || !isWordChar(src[i - 1]))
            if (canOpen && (ch !== '~' || double)) {
                const end = findClosing(src, i + delim.length, delim)
                if (end !== -1) {
                    const key = nextKey()
                    const inner = parseInline(src.slice(i + delim.length, end), key)
                    push(
                        ch === '~' ? <del key={key}>{inner}</del>
                            : double ? <strong key={key}>{inner}</strong>
                                : <em key={key}>{inner}</em>,
                    )
                    i = end + delim.length
                    continue
                }
            }
        }

        buffer += ch
        i++
    }
    flush()
    return out
}

function CodeBlock({ code, lang }: { code: string; lang: string }): ReactElement {
    const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle')

    const copy = async () => {
        let ok = false
        try {
            await navigator.clipboard.writeText(code)
            ok = true
        } catch {
            // Contexte non sécurisé (http) ou permission refusée : repli sur execCommand.
            const area = document.createElement('textarea')
            area.value = code
            area.setAttribute('readonly', '')
            area.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
            document.body.appendChild(area)
            area.select()
            try { ok = document.execCommand('copy') } catch { ok = false }
            area.remove()
        }
        setState(ok ? 'ok' : 'fail')
        window.setTimeout(() => setState('idle'), 1600)
    }

    return (
        <div className="md-code">
            <div className="md-code__bar">
                <span>{lang || 'code'}</span>
                <button type="button" onClick={copy}>
                    {state === 'ok' ? 'Copié ✓' : state === 'fail' ? 'Échec' : 'Copier'}
                </button>
            </div>
            <pre tabIndex={0}><code>{code}</code></pre>
        </div>
    )
}

const splitRow = (line: string) =>
    line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'))

function parseBlocks(markdown: string, keyPrefix: string): ReactNode[] {
    const lines = markdown.replace(/\r/g, '').replace(/\t/g, '    ').split('\n')
    const blocks: ReactNode[] = []
    let index = 0
    let counter = 0
    const nextKey = () => `${keyPrefix}-${counter++}`

    const startsBlock = (line: string, next: string | undefined) =>
        FENCE.test(line) || HEADING.test(line) || HR.test(line) || /^\s*>/.test(line) || LIST_ITEM.test(line) ||
        (line.includes('|') && next !== undefined && TABLE_SEPARATOR.test(next) && next.includes('-'))

    function parseList(start: number): [ReactNode, number] {
        const first = LIST_ITEM.exec(lines[start]) as RegExpExecArray
        const indent = first[1].length
        const ordered = /\d/.test(first[2])
        const startNumber = ordered ? parseInt(first[2], 10) : 1
        const key = nextKey()
        const items: ReactNode[] = []
        let i = start

        while (i < lines.length) {
            const match = LIST_ITEM.exec(lines[i])
            if (!match || match[1].length < indent || match[1].length >= indent + 2) break
            if (/\d/.test(match[2]) !== ordered) break

            let text = match[3]
            const children: ReactNode[] = []
            i++
            while (i < lines.length) {
                const line = lines[i]
                if (!line.trim()) {
                    // Ligne vide : la liste continue seulement si la suite est un item ou du texte indenté.
                    let j = i
                    while (j < lines.length && !lines[j].trim()) j++
                    const following = lines[j]
                    if (following === undefined) { i = j; break }
                    const fm = LIST_ITEM.exec(following)
                    const indented = following.length - following.trimStart().length
                    if ((fm && fm[1].length >= indent) || (!fm && indented >= indent + 2)) { i = j; continue }
                    break
                }
                const nested = LIST_ITEM.exec(line)
                if (nested && nested[1].length >= indent + 2) {
                    const [list, next] = parseList(i)
                    children.push(list)
                    i = next
                    continue
                }
                if (nested) break
                const lead = line.length - line.trimStart().length
                if (lead >= indent + 1 && !FENCE.test(line)) {
                    text += `\n${line.trim()}`
                    i++
                    continue
                }
                break
            }

            const task = /^\[([ xX])\]\s+(.*)$/s.exec(text)
            const itemKey = `${key}-${items.length}`
            items.push(
                <li key={itemKey} className={task ? 'md-task' : undefined}>
                    {task && <span className="md-task__box" aria-hidden="true">{task[1] === ' ' ? '☐' : '☑'}</span>}
                    {parseInline(task ? task[2] : text, itemKey)}
                    {children}
                </li>,
            )
        }
        const node = ordered
            ? <ol key={key} start={startNumber !== 1 ? startNumber : undefined}>{items}</ol>
            : <ul key={key}>{items}</ul>
        return [node, i]
    }

    while (index < lines.length) {
        const line = lines[index]
        if (!line.trim()) { index++; continue }

        const fence = FENCE.exec(line)
        if (fence) {
            const marker = fence[1][0]
            const size = fence[1].length
            const closing = new RegExp(`^\\s*${marker === '`' ? '`' : '~'}{${size},}\\s*$`)
            const code: string[] = []
            index++
            while (index < lines.length && !closing.test(lines[index])) code.push(lines[index++])
            if (index < lines.length) index++
            blocks.push(<CodeBlock key={nextKey()} code={code.join('\n')} lang={fence[2]} />)
            continue
        }

        const heading = HEADING.exec(line)
        if (heading) {
            // Dans une bulle de chat, un titre ne doit pas dépasser h3.
            const level = Math.min(5, Math.max(3, heading[1].length + 2))
            const key = nextKey()
            blocks.push(createElement(`h${level}`, { key, className: 'md-h' }, parseInline(heading[2], key)))
            index++
            continue
        }

        if (HR.test(line)) {
            blocks.push(<hr key={nextKey()} />)
            index++
            continue
        }

        if (/^\s*>/.test(line)) {
            const quote: string[] = []
            while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''))
            const key = nextKey()
            blocks.push(<blockquote key={key}>{parseBlocks(quote.join('\n'), key)}</blockquote>)
            continue
        }

        const nextLine = lines[index + 1]
        if (line.includes('|') && nextLine !== undefined && TABLE_SEPARATOR.test(nextLine) && nextLine.includes('-')) {
            const header = splitRow(line)
            const align = splitRow(nextLine).map((cell) =>
                cell.startsWith(':') && cell.endsWith(':') ? 'center' : cell.endsWith(':') ? 'right' : cell.startsWith(':') ? 'left' : undefined,
            )
            const rows: string[][] = []
            index += 2
            while (index < lines.length && lines[index].trim() && lines[index].includes('|')) rows.push(splitRow(lines[index++]))
            const key = nextKey()
            blocks.push(
                <div className="md-table" key={key}>
                    <table>
                        <thead>
                            <tr>{header.map((cell, c) => <th key={c} style={{ textAlign: align[c] }}>{parseInline(cell, `${key}h${c}`)}</th>)}</tr>
                        </thead>
                        <tbody>
                            {rows.map((row, r) => (
                                <tr key={r}>
                                    {header.map((_, c) => <td key={c} style={{ textAlign: align[c] }}>{parseInline(row[c] ?? '', `${key}r${r}c${c}`)}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>,
            )
            continue
        }

        if (LIST_ITEM.test(line)) {
            const [list, next] = parseList(index)
            blocks.push(list)
            index = Math.max(next, index + 1)
            continue
        }

        const paragraph = [line.trim()]
        index++
        while (index < lines.length && lines[index].trim() && !startsBlock(lines[index], lines[index + 1])) {
            paragraph.push(lines[index++].trim())
        }
        const key = nextKey()
        blocks.push(<p key={key}>{parseInline(paragraph.join('\n'), key)}</p>)
    }
    return blocks
}

export function Markdown({ text }: { text: string }): ReactElement {
    return <div className="md">{parseBlocks(text, 'm')}</div>
}
