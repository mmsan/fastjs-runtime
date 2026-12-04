import {loadI18n, normalizeLocale} from './i18n.js'

/** Matches only explicitly declared local semantic-option aliases; never rewrites the query. */
export function matchesCommandOption(sourceFile, option, search, locale) {
  const values = loadI18n(sourceFile)?.commandOptions?.[option]
  if(!values || typeof values !== 'object') return false
  if(typeof locale !== 'string' || !locale.trim()) return false
  const requested = normalizeLocale(locale)
  // English remains a valid keyword alongside the active display language.
  const locales = [...new Set([requested, 'en'])]
  const aliases = locales.flatMap(language => {
    const value = values[language]
    return Array.isArray(value) ? value : [value]
  }).filter(value => typeof value === 'string' && value.trim())
  const query = String(search ?? '').normalize('NFKC').toLocaleLowerCase()
  return aliases.some(value => {
    const words = value.normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/)
    const pattern = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
    return new RegExp(`(?<![\\p{L}\\p{N}_])${pattern}(?![\\p{L}\\p{N}_])`, 'u').test(query)
  })
}
