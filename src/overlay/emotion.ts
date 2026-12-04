export const EMOTIONS = ['neutre', 'content', 'perplexe', 'venere'] as const
export type Emotion = (typeof EMOTIONS)[number]

export const isEmotion = (value: unknown): value is Emotion =>
    typeof value === 'string' && (EMOTIONS as readonly string[]).includes(value)

/** Image affichée pour chaque émotion (perplexe réutilise la tête neutre, animée en CSS). */
export const EMOTION_IMAGE: Record<Emotion, 'neutre' | 'content' | 'venere'> = {
    neutre: 'neutre',
    content: 'content',
    perplexe: 'neutre',
    venere: 'venere',
}

export const IMAGE_FILE = {
    neutre: 'img/francis.png',
    content: 'img/francis-happy.png',
    venere: 'img/francis-venere.png',
} as const

/** Petite phrase de statut dans l'en-tête du chat. */
export const EMOTION_STATUS: Record<Emotion, string> = {
    neutre: 'Informaticien du musée · généralement compilé',
    content: 'En pleine forme · GG !',
    perplexe: 'Erreur 404 : réponse en cours de recherche',
    venere: 'Rage quit imminent · ping à 999 ms',
}

export const THINKING_STATUS = 'Compilation de la réponse…'

/** Particules émises quand l'humeur change. */
export const EMOTION_BURST: Record<Emotion, string[]> = {
    neutre: [],
    content: ['✨', '🎮', '⭐', '🎉', '✨', '🕹️'],
    perplexe: ['❓', '🤔', '❓', '💭'],
    venere: ['💢', '🔥', '💥', '💢', '😤', '🔥'],
}
