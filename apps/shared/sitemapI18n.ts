import { XMLParser } from 'fast-xml-parser'
import type { LinkItem } from 'sitemap'
import { SitemapStream, streamToPromise } from 'sitemap'
import { readyLocalesForSitemapListing, translationBasePath, type TranslationStoreReader } from './translationReadiness'

export type SitemapUrlMeta = {
  loc: string
  lastmod?: string
  changefreq?: string
  priority?: number
  links?: LinkItem[]
}

const sitemapParser = new XMLParser()

export function parseSitemapUrlsetXml(xml: string): SitemapUrlMeta[] {
  const jsonObj = sitemapParser.parse(xml) as { urlset?: { url?: SitemapUrlMeta | SitemapUrlMeta[] } }
  const rawUrls = jsonObj?.urlset?.url
  if (!rawUrls) return []
  return Array.isArray(rawUrls) ? rawUrls : [rawUrls]
}

export async function renderSitemapUrlsetXml(hostname: string, entries: readonly SitemapUrlMeta[]): Promise<string> {
  const smStream = new SitemapStream({ hostname })
  for (const item of entries) {
    smStream.write({
      url: item.loc,
      lastmod: item.lastmod,
      changefreq: item.changefreq,
      priority: item.priority,
      ...(item.links ? { links: item.links } : {}),
    })
  }
  smStream.end()
  return (await streamToPromise(smStream)).toString()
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

export async function readyLocalesForSitemapUrl(
  store: TranslationStoreReader | undefined,
  englishLoc: string,
  options?: { deadlineAt?: number },
): Promise<string[]> {
  if (options?.deadlineAt !== undefined && Date.now() > options.deadlineAt) return ['en']
  if (!store) return ['en']
  return readyLocalesForSitemapListing(store, new URL(englishLoc))
}

export function deduplicateEnglishCanonicalSitemapUrls(urls: readonly SitemapUrlMeta[]): SitemapUrlMeta[] {
  if (urls.length === 0) return []
  const origin = new URL(urls[0].loc).origin
  const byEnglishLoc = new Map<string, SitemapUrlMeta>()
  for (const item of urls) {
    const englishPathname = translationBasePath(new URL(item.loc).pathname)
    const englishLoc = absoluteLocaleUrl(origin, 'en', englishPathname)
    if (!byEnglishLoc.has(englishLoc)) byEnglishLoc.set(englishLoc, { ...item, loc: englishLoc })
  }
  return [...byEnglishLoc.values()].sort((left, right) => left.loc.localeCompare(right.loc))
}

export type SitemapExpansionAbortSignal = { aborted: boolean }

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
  abort?: SitemapExpansionAbortSignal,
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let index = 0
  let failure: unknown
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      if (abort?.aborted) return
      const current = index
      index += 1
      try {
        results[current] = await mapper(items[current])
      } catch (error) {
        if (abort) abort.aborted = true
        failure = error
        return
      }
    }
  })
  await Promise.allSettled(workers)
  if (failure) throw failure
  if (abort?.aborted) throw new Error('sitemap expansion aborted after failure')
  return results
}

export async function expandEnglishSitemapUrls(
  englishUrls: readonly SitemapUrlMeta[],
  store: TranslationStoreReader | undefined,
  options?: { concurrency?: number; deadlineAt?: number; abort?: SitemapExpansionAbortSignal },
): Promise<SitemapUrlMeta[]> {
  const canonicalEnglishUrls = deduplicateEnglishCanonicalSitemapUrls(englishUrls)
  if (canonicalEnglishUrls.length === 0) return []
  const origin = new URL(canonicalEnglishUrls[0].loc).origin
  const concurrency = options?.concurrency ?? 32
  const deadlineAt = options?.deadlineAt

  const perPage = await mapWithConcurrency(
    canonicalEnglishUrls,
    concurrency,
    async (item) => {
      if (options?.abort?.aborted) throw new Error('sitemap expansion aborted')
      const englishPathname = new URL(item.loc).pathname
      const readyLocales = await readyLocalesForSitemapUrl(store, item.loc, { deadlineAt })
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
    },
    options?.abort,
  )

  const expanded = perPage.flat().sort((left, right) => left.loc.localeCompare(right.loc))
  return expanded
}