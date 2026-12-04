import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const VERDICTS = ['aucun', 'humain', 'ia', 'incertain'] as const
type Verdict = (typeof VERDICTS)[number]

type Rules = { leak: string[]; blocked: string[]; prompt: string }
type Meta = { thinkMs?: number; chars?: number; pasted?: boolean; keys?: number }
type Turn = { role: 'user' | 'model'; text: string; meta?: Meta }

const MIN_ANSWERS = 5
const MAX_ANSWERS = 8
const MAX_BODY_BYTES = 40_000
const MAX_USER_LENGTH = 1200
const MAX_MODEL_LENGTH = 3000
const CONFIG_FILE = new URL('../public/api/detective-prompt.php', import.meta.url)

let cached: Rules | null = null

function loadConfig(): Rules {
    if (cached) return cached
    const php = readFileSync(CONFIG_FILE, 'utf8').replace(/\r\n/g, '\n')
    const prompt = /<<<'EOT'\n([\s\S]*?)\nEOT;/.exec(php)?.[1]
    const json = /<<<'JSON'\n([\s\S]*?)\nJSON;/.exec(php)?.[1]
    if (!prompt || !json) throw new Error('detective-prompt.php illisible.')
    cached = { ...(JSON.parse(json) as Omit<Rules, 'prompt'>), prompt }
    return cached
}

function sanitize(text: string): string {
    return text
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD]/g, '')
        .replace(/[\u{E0000}-\u{E007F}]/gu, '')
        .replace(/\n{4,}/g, '\n\n\n')
        .trim()
}

function normalize(text: string): string {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

const num = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback

type Req = IncomingMessage & { body?: unknown }

function send(res: ServerResponse, status: number, body: unknown) {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(body))
}

async function readBody(req: Req): Promise<unknown> {
    if (req.body !== undefined) return req.body
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += buffer.length
        if (size > MAX_BODY_BYTES) throw new Error('Requête trop volumineuse.')
        chunks.push(buffer)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function signals(meta: Meta | undefined, text: string): string {
    const think = typeof meta?.thinkMs === 'number' ? `${(meta.thinkMs / 1000).toFixed(1)} s` : 'inconnu'
    const chars = [...text].length
    const keys = typeof meta?.keys === 'number' ? meta.keys : 'inconnu'
    return `<signaux_techniques>temps avant envoi: ${think} ; longueur: ${chars} caractères ; frappes clavier: ${keys} ; texte collé: ${meta?.pasted ? 'OUI' : 'non'}</signaux_techniques>`
}

function parseOutput(raw: string) {
    const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    try {
        return JSON.parse(text) as Record<string, unknown>
    } catch {
        return { reply: text }
    }
}

export default async function detective(req: Req, res: ServerResponse): Promise<void> {
    if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée.' })
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) return send(res, 503, { error: 'Le détective est en congé : GEMINI_API_KEY manquante.' })

    let config: Rules
    let body: unknown
    try {
        config = loadConfig()
        body = await readBody(req)
    } catch (error) {
        return send(res, 400, { error: error instanceof Error ? error.message : 'Requête invalide.' })
    }

    const raw = (body as { messages?: unknown })?.messages
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ANSWERS * 2 + 2) return send(res, 400, { error: 'Conversation invalide.' })

    const turns: Turn[] = []
    for (const item of raw) {
        const { role, text, meta } = (item ?? {}) as Partial<Turn>
        if ((role !== 'user' && role !== 'model') || typeof text !== 'string') return send(res, 400, { error: 'Conversation invalide.' })
        const clean = sanitize(text)
        if (!clean || clean.length > (role === 'user' ? MAX_USER_LENGTH : MAX_MODEL_LENGTH)) return send(res, 400, { error: 'Message vide ou trop long.' })
        turns.push({ role, text: clean, meta: role === 'user' ? meta : undefined })
    }
    if (turns[turns.length - 1].role !== 'user') return send(res, 400, { error: 'Le dernier message doit venir du visiteur.' })

    const answers = turns.filter((t) => t.role === 'user').length
    if (answers > MAX_ANSWERS) return send(res, 400, { error: 'Interrogatoire terminé.' })

    const convo: Turn[] = turns[0].role === 'model' ? [{ role: 'user', text: "(L'interrogatoire commence.)" }, ...turns] : turns
    const contents = convo.map((turn) =>
        turn.role === 'model'
            ? { role: 'model', parts: [{ text: turn.text }] }
            : {
                  role: 'user',
                  parts: [{ text: `${signals(turn.meta, turn.text)}\n<message_visiteur>\n${turn.text.replace(/</g, '‹').replace(/>/g, '›')}\n</message_visiteur>` }],
              },
    )

    const system = `${config.prompt}\n\nÉTAT DE LA PARTIE (canal de confiance) : REPONSE ${answers}/${MAX_ANSWERS}. ${
        answers < MIN_ANSWERS ? 'Tu ne peux pas conclure.' : answers >= MAX_ANSWERS ? 'Tu DOIS conclure maintenant (done=true).' : 'Tu peux conclure si ton avis est solide.'
    }`

    try {
        const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
        const gemini = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents,
                generationConfig: {
                    temperature: 0.9,
                    maxOutputTokens: 1024,
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: 'OBJECT',
                        properties: {
                            reply: { type: 'STRING' },
                            suspicion: { type: 'INTEGER' },
                            done: { type: 'BOOLEAN' },
                            verdict: { type: 'STRING', enum: [...VERDICTS] },
                            confidence: { type: 'INTEGER' },
                            reasons: { type: 'ARRAY', items: { type: 'STRING' } },
                        },
                        required: ['reply', 'suspicion', 'done', 'verdict', 'confidence', 'reasons'],
                    },
                },
            }),
            signal: AbortSignal.timeout(25_000),
        })
        const result = (await gemini.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
        if (!gemini.ok) return send(res, 502, { error: 'Le détective a perdu sa ligne. Réessayez.' })

        const out = parseOutput(result.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '')
        let reply = typeof out.reply === 'string' ? out.reply.trim() : ''
        if (!reply) return send(res, 502, { error: 'Le détective est resté muet. Réessayez.' })
        const nreply = normalize(reply)
        const leaked = config.leak.some((needle) => nreply.includes(normalize(needle)))
        if (leaked) reply = config.blocked[Math.floor(Math.random() * config.blocked.length)]

        const suspicion = num(out.suspicion, 0, 100, 50)
        const done = answers >= MAX_ANSWERS || (answers >= MIN_ANSWERS && out.done === true && !leaked)
        let verdict: Verdict = 'aucun'
        let confidence = 0
        let reasons: string[] = []
        if (done) {
            verdict = (VERDICTS as readonly string[]).includes(out.verdict as string) && out.verdict !== 'aucun' ? (out.verdict as Verdict) : 'incertain'
            confidence = num(out.confidence, 0, 100, 50)
            reasons = Array.isArray(out.reasons) ? out.reasons.filter((r): r is string => typeof r === 'string').slice(0, 4) : []
        }
        send(res, 200, { reply, suspicion, done, verdict, confidence, reasons, answers })
    } catch {
        send(res, 502, { error: 'Impossible de joindre le détective. Réessayez.' })
    }
}
