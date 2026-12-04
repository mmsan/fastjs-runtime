// Register the installed calendar locale data; picker values remain exact ISO strings.
import 'dayjs/locale/zh-cn'
import 'dayjs/locale/zh-tw'
import 'dayjs/locale/es'
import 'dayjs/locale/ja'
import 'dayjs/locale/de'
import 'dayjs/locale/fr'
import 'dayjs/locale/ko'
import { computed, inject, provide, readonly, ref, type InjectionKey } from 'vue'
import en from 'element-plus/es/locale/lang/en'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import zhTw from 'element-plus/es/locale/lang/zh-tw'
import es from 'element-plus/es/locale/lang/es'
import ja from 'element-plus/es/locale/lang/ja'
import de from 'element-plus/es/locale/lang/de'
import fr from 'element-plus/es/locale/lang/fr'
import ko from 'element-plus/es/locale/lang/ko'
import { catalogs } from './catalogs'
export const supportedLocales = ['en', 'zh-CN', 'zh-TW', 'es', 'ja', 'de', 'fr', 'ko'] as const
export type ConfigLocale = typeof supportedLocales[number]
/** Same canonical fallback as Host I18n.NormalizeLocale, never navigator/storage. */
export function normalizeLocale(value: unknown): ConfigLocale {
  if (typeof value !== 'string') return 'en'
  const locale = value.trim().replace(/_/g, '-').toLowerCase()
  if (/^zh-(cn|sg|hans)(-|$)/.test(locale)) return 'zh-CN'
  if (/^zh-(tw|hk|mo|hant)(-|$)/.test(locale)) return 'zh-TW'
  const family = locale.split('-')[0]
  return (['en', 'es', 'ja', 'de', 'fr', 'ko'] as string[]).includes(family) ? family as ConfigLocale : 'en'
}
export type MessageParams = Record<string, string | number>
const elementLocales = { en, 'zh-CN': zhCn, 'zh-TW': zhTw, es, ja, de, fr, ko }
const templateMessages = Object.keys(catalogs.en).filter(key => /\{\w+\}/.test(key)).map(key => {
  const names: string[] = []
  const pattern = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, name: string) => { names.push(name); return '(.+?)' })
  return { key, names, pattern: new RegExp(`^${pattern}$`) }
})
export function translate(locale: ConfigLocale, key: string, params: MessageParams = {}): string {
  const value = catalogs[locale][key] ?? catalogs.en[key]
  if (value === undefined) return key // Unknown user/Host text remains byte-for-byte unchanged.
  return value.replace(/\{(\w+)\}/g, (token, name: string) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : token)
}
/** Only for known application notices/errors. Never pass script names/values/labels here. */
export function translateUiMessage(locale: ConfigLocale, message: string): string {
  if (Object.prototype.hasOwnProperty.call(catalogs.en, message)) return translate(locale, message)
  const parts = message.split(/(?<=。)\s+|；/u)
  if (parts.length > 1) return parts.map(part => translateUiMessage(locale, part)).join(' ')
  for (const template of templateMessages) {
    const match = template.pattern.exec(message)
    if (match) return translate(locale, template.key, Object.fromEntries(template.names.map((name, i) => [name, ['error', 'warnings'].includes(name) ? translateUiMessage(locale, match[i + 1]) : match[i + 1]])))
  }
  return message
}
export function createConfigI18n(initial?: unknown) {
  const locale = ref<ConfigLocale>(normalizeLocale(initial))
  const setHostLocale = (value: unknown) => { locale.value = normalizeLocale(value) }
  const t = (key: string, params?: MessageParams) => translate(locale.value, key, params)
  const ui = (message: string) => translateUiMessage(locale.value, message)
  const displayTime = (value: string | number | Date) => {
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(date) : t('时间不可用')
  }
  return { locale: readonly(locale), setHostLocale, t, ui, displayTime, elementPlusLocale: computed(() => elementLocales[locale.value]) }
}
export type ConfigI18n = ReturnType<typeof createConfigI18n>
export const configI18nKey: InjectionKey<ConfigI18n> = Symbol('FastGoTo Host locale')
export function provideConfigI18n(value: ConfigI18n) { provide(configI18nKey, value); return value }
export function useConfigI18n(): ConfigI18n { return inject(configI18nKey) ?? createConfigI18n() }
