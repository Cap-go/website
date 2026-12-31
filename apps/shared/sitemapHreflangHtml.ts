import { TRANSLATED_LOCALES } from './translationReadiness'

function linkAttribute(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')
  const match = tag.match(re)
  return match ? (match[1] ?? match[2]) : undefined
}

/** Matches withTranslationReadiness head alternates on live HTML. */
export function readyLocalesFromHtmlHreflang(html: string): string[] {
  const ready = new Set<string>(['en'])
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (linkAttribute(tag, 'rel')?.toLowerCase() !== 'alternate') continue
    const lang = linkAttribute(tag, 'hreflang')
    if (!lang || lang === 'x-default') continue
    if (lang === 'en' || (TRANSLATED_LOCALES as readonly string[]).includes(lang)) ready.add(lang)
  }
  return ['en', ...(TRANSLATED_LOCALES as readonly string[]).filter((locale) => ready.has(locale))]
}