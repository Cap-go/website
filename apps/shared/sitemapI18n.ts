import type { LinkItem } from 'sitemap'
import { readyTranslationLocales, translationBasePath, type TranslationStoreReader } from './translationReadiness'

export type SitemapUrlMeta = {
  loc: string
  lastmod?: string
  changefreq?: string
  priority?: number
  links?: LinkItem[]
}

export function absoluteLocaleUrl(origin: string, locale: string, englishPathname: string): string {
  const basePath = translationBasePath(englishPathname)
  const url = new URL(origin)
  url.pathname = locale === 'en' ? basePath : basePath === '/' ? `/${locale}/` : `/${locale}${basePath}`
  url.search = ''
  return url.toString()
}

export function hreflangLinksForReadyLocales(origin: string, englishPathname: string, readyLocales: readonly string[]): LinkItem[] {
  const englishUrl = absoluteLocaleUrl(origin, 'en', englishPathname)
  const links: LinkItem[] = readyLocales.map((locale) => ({
    lang: locale,
    url: absoluteLocaleUrl(origin, locale, englishPathname),
  }))
  links.push({ lang: 'x-default', url: englishUrl })
  return links
}

export async function readyLocalesForSitemapUrl(store: TranslationStoreReader | undefined, englishLoc: string): Promise<string[]> {
  if (!store) return ['en']
  return readyTranslationLocales(store, new URL(englishLoc))
}

async function mapWithConcurrency<T, R>(items: readonly T[], concurrency: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let index = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = index
      index += 1
      results[current] = await mapper(items[current])
    }
  })
  await Promise.all(workers)
  return results
}

export async function expandEnglishSitemapUrls(
  englishUrls: readonly SitemapUrlMeta[],
  store: TranslationStoreReader | undefined,
  options?: { concurrency?: number },
): Promise<SitemapUrlMeta[]> {
  if (englishUrls.length === 0) return []
  const origin = new URL(englishUrls[0].loc).origin
  const concurrency = options?.concurrency ?? 32

  const perPage = await mapWithConcurrency(englishUrls, concurrency, async (item) => {
    const englishPathname = new URL(item.loc).pathname
    const readyLocales = await readyLocalesForSitemapUrl(store, item.loc)
    const links = hreflangLinksForReadyLocales(origin, englishPathname, readyLocales)
    return readyLocales.map(
      (locale): SitemapUrlMeta => ({
        loc: absoluteLocaleUrl(origin, locale, englishPathname),
        lastmod: item.lastmod,
        changefreq: item.changefreq,
        priority: item.priority,
        links,
      }),
    )
  })

  const expanded = perPage.flat().sort((left, right) => left.loc.localeCompare(right.loc))
  return expanded
}