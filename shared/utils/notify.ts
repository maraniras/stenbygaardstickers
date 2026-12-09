// Typer af notifikationer man kan slå til og fra (gemt på brugeren, standard: til).
// "stickers", "updates", "crossword" og "market" virker også uden login.
export type NotifyType =
  | 'messages'
  | 'market'
  | 'market-alerts'
  | 'stickers'
  | 'updates'
  | 'badges'
  | 'levels'
  | 'records'
  | 'tags'
  | 'replies'
  | 'comments'
  | 'likes'
  | 'gifts'
  | 'parcels'
  | 'crossword'
  | 'christmas'

export const NOTIFY_TYPES: { type: NotifyType; emoji: string; label: string; desc: string }[] = [
  {
    type: 'messages',
    emoji: '📣',
    label: 'Beskeder fra admin',
    desc: 'Planlagte beskeder fra administratoren',
  },
  {
    type: 'market',
    emoji: '📈',
    label: 'Bananbørsen',
    desc: 'Startdato, én dag og én time før første åbning samt ved åbningen',
  },
  {
    type: 'market-alerts',
    emoji: '🔔',
    label: 'Kursalarmer',
    desc: 'Når en aktie når en kursgrænse, du selv har valgt',
  },
  {
    type: 'christmas',
    emoji: '🎄',
    label: 'Julespil',
    desc: 'Når julespillene starter, og julekalenderen åbner',
  },
  {
    type: 'crossword',
    emoji: '🧩',
    label: 'Kryds & tværs',
    desc: 'Startdato, påmindelser, morgenstatus kl. 06, åbning, vinderen og når en ven stjæler dit bogstav',
  },
  {
    type: 'parcels',
    emoji: '🎲',
    label: 'Pakkeleg',
    desc: 'Tilmelding, påmindelser, spilstart, tomt bord, stjålne pakker og præmier',
  },
  {
    type: 'gifts',
    emoji: '🎁',
    label: 'Gaver',
    desc: 'Gaver fra andre brugere og særlige gavekampagner',
  },
  { type: 'stickers', emoji: '📍', label: 'Nye stickers', desc: 'Når Emil lander et nyt sted' },
  {
    type: 'updates',
    emoji: '🆕',
    label: 'Appopdateringer',
    desc: 'Når en ny version af appen udgives',
  },
  {
    type: 'badges',
    emoji: '🏅',
    label: 'Nye badges',
    desc: 'Når du får en badge eller et nyt trin',
  },
  { type: 'levels', emoji: '⬆️', label: 'Level op', desc: 'Når du når et nyt level' },
  {
    type: 'records',
    emoji: '🏆',
    label: 'Rekorder',
    desc: 'Når du får en rekord – eller nogen tager din',
  },
  { type: 'tags', emoji: '🏷️', label: 'Tags', desc: 'Når nogen tagger dig i en kommentar' },
  { type: 'replies', emoji: '↩️', label: 'Svar', desc: 'Når nogen svarer på din kommentar' },
  {
    type: 'comments',
    emoji: '💬',
    label: 'Kommentarer',
    desc: 'På stickers, du har sat op eller selv har kommenteret',
  },
  {
    type: 'likes',
    emoji: '👍',
    label: '👍 på dine kommentarer',
    desc: 'Højst én gang i timen pr. kommentar',
  },
]

export type NotifyPrefs = Partial<Record<NotifyType, boolean>>

export const isNotifyType = (t: unknown): t is NotifyType => NOTIFY_TYPES.some((n) => n.type === t)

/** Standard er til */
export const wants = (prefs: NotifyPrefs | undefined, type: NotifyType) => prefs?.[type] !== false
