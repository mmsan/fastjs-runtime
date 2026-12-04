/** Canonical Host UI languages. Empty/unknown transport values fall back to English. */
export const supportedLocales = Object.freeze(['en', 'zh-CN', 'zh-TW', 'es', 'ja', 'de', 'fr', 'ko'])
export function normalizeHostLocale(value) {
  if(typeof value !== 'string') return 'en'
  const text = value.trim().replaceAll('_', '-')
  if(/^zh-(CN|SG|Hans)(-|$)/i.test(text)) return 'zh-CN'
  if(/^zh-(TW|HK|MO|Hant)(-|$)/i.test(text)) return 'zh-TW'
  return supportedLocales.find(locale => locale.toLowerCase() === text.toLowerCase()) ?? supportedLocales.find(locale => locale === text.split('-')[0].toLowerCase()) ?? 'en'
}
