import { createHash } from 'node:crypto'
export interface ErasureIdentity {
  name: string
  tokens: string[]
  endpoints: string[]
}
export const erasedName = 'Slettet bruger'
const fold = (s: string) => s.normalize('NFC').toLocaleLowerCase('da')
export const erasureFingerprint = (name: string) =>
  createHash('sha256').update(fold(name)).digest('hex')
export function erasureRules(identity: ErasureIdentity) {
  const key = fold(identity.name)
  const exact = new Set([key, `u:${key}`, ...identity.tokens, ...identity.endpoints].map(fold))
  const escaped = identity.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const mention = new RegExp(`(?<![\\p{L}\\p{N}])@?${escaped}(?![\\p{L}\\p{N}])`, 'giu')
  const owns = (value: string) => exact.has(fold(value))
  const indexReference = new RegExp(`(?:^|[:|])(?:u:)?${escaped}(?:$|[:|])`, 'iu')
  const ownsIndex = (value: string) => owns(value) || indexReference.test(value)
  const textFields = new Set([
    'text',
    'body',
    'label',
    'description',
    'title',
    'message',
    'url',
    'href',
    'alt',
  ])
  function scrub(value: unknown, context = ''): unknown {
    if (typeof value === 'string') {
      try {
        const parsed: unknown = JSON.parse(value)
        if (parsed && typeof parsed === 'object') return JSON.stringify(scrub(parsed))
      } catch {}
      if (owns(value)) return erasedName
      if (!textFields.has(context) && !indexReference.test(value)) return value
      let clean = value.replace(mention, erasedName)
      for (const name of [identity.name, key])
        if (encodeURIComponent(name) !== name)
          clean = clean.replaceAll(encodeURIComponent(name), encodeURIComponent(erasedName))
      return clean
    }
    if (Array.isArray(value))
      return value
        .filter((item) => !(typeof item === 'string' && owns(item)))
        .filter(
          (item) =>
            !(
              item &&
              typeof item === 'object' &&
              'devices' in item &&
              'name' in item &&
              owns(String(item.name))
            ),
        )
        .map((item) => scrub(item, context))
    if (!value || typeof value !== 'object') return value
    const record = value as Record<string, unknown>
    const output: Record<string, unknown> = {}
    const authored = typeof record.author === 'string' && owns(record.author)
    for (const [field, item] of Object.entries(record)) {
      if (owns(field)) continue
      // Remove references from keyed indices as well as visible names.
      const cleanField =
        field.includes(':') || field.includes('|')
          ? field.replace(mention, `deleted-${erasureFingerprint(identity.name).slice(0, 12)}`)
          : field
      if (authored && ['text', 'body', 'mentions'].includes(field)) {
        output[cleanField] = field === 'mentions' ? [] : 'Kommentaren er slettet.'
      } else output[cleanField] = scrub(item, field)
    }
    return output
  }
  function ownsKey(storageKey: string) {
    return (
      /^(economy(?:-public|-games|-effects|-journal(?:-index|-seeded|-legacy|-archives)?)?):/.test(
        storageKey,
      ) && [key, encodeURIComponent(key)].some((suffix) => storageKey.endsWith(`:${suffix}`))
    )
  }
  return { owns, ownsIndex, ownsKey, scrub }
}
