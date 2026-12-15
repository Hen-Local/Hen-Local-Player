import en from './en'
import zh from './zh'
import names from '../../../../interface-languages.json'
import { localeCode } from '../languages'

export type Messages = Record<keyof typeof en, string>
export type MessageKey = keyof Messages
export type UiLanguage = keyof typeof names
export const interfaceLanguages = names
const catalogs = import.meta.glob<Messages>('./locales/*.json', { import: 'default' })

export function isUiLanguage(code: string): code is UiLanguage {
  return Object.hasOwn(names, code)
}

export function uiLanguageTag(code: string) {
  return code === 'zh' ? 'zh-Hans' : code
}

export function resolveUiLanguage(preference: string, systemLanguages: readonly string[]): UiLanguage {
  const candidates = preference === 'system' ? systemLanguages : [preference]
  for (const tag of candidates) {
    const code = localeCode(tag)
    if (code === 'no') return 'nb'
    if (isUiLanguage(code)) return code
  }
  return 'en'
}

export async function loadMessages(locale: UiLanguage): Promise<Messages> {
  if (locale === 'en') return en
  if (locale === 'zh') return zh
  return catalogs[`./locales/${locale}.json`]()
}
