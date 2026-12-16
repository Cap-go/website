import { expect, test } from 'bun:test'
import { translationReadinessManifestKey, type TranslationStoreReader } from './translationReadiness'
import { absoluteLocaleUrl, expandEnglishSitemapUrls, hreflangLinksForReadyLocales } from './sitemapI18n'

const ORIGIN = 'https://capgo.app'

function manifestStore(manifestByPath: Record<string, string[]>): TranslationStoreReader {
  return {
    async get(key: string) {
      for (const [pathname, locales] of Object.entries(manifestByPath)) {
        const url = new URL(pathname, ORIGIN)
        const manifestKey = await translationReadinessManifestKey(url)
        if (manifestKey === key) {
          return {
            text: async () => JSON.stringify({ locales, updatedAt: Date.now() }),
          }
        }
      }
      return null
    },
  }
}

test('hreflang alternates include every ready locale and x-default English', () => {
  const links = hreflangLinksForReadyLocales(ORIGIN, '/pricing/', ['en', 'fr', 'de'])
  expect(links).toEqual([
    { lang: 'en', url: 'https://capgo.app/pricing/' },
    { lang: 'fr', url: 'https://capgo.app/fr/pricing/' },
    { lang: 'de', url: 'https://capgo.app/de/pricing/' },
    { lang: 'x-default', url: 'https://capgo.app/pricing/' },
  ])
})

test('expanded sitemap lists locale URLs with reciprocal hreflang alternates', async () => {
  const store = manifestStore({
    '/pricing/': ['en', 'fr'],
    '/docs/': ['en'],
  })
  const expanded = await expandEnglishSitemapUrls(
    [
      { loc: 'https://capgo.app/pricing/' },
      { loc: 'https://capgo.app/docs/' },
    ],
    store,
  )

  expect(expanded.map((entry) => entry.loc).sort()).toEqual(['https://capgo.app/docs/', 'https://capgo.app/fr/pricing/', 'https://capgo.app/pricing/'])

  const pricing = expanded.find((entry) => entry.loc === 'https://capgo.app/fr/pricing/')
  expect(pricing?.links).toEqual([
    { lang: 'en', url: 'https://capgo.app/pricing/' },
    { lang: 'fr', url: 'https://capgo.app/fr/pricing/' },
    { lang: 'x-default', url: 'https://capgo.app/pricing/' },
  ])

  const docsOnly = expanded.find((entry) => entry.loc === 'https://capgo.app/docs/')
  expect(docsOnly?.links).toEqual([
    { lang: 'en', url: 'https://capgo.app/docs/' },
    { lang: 'x-default', url: 'https://capgo.app/docs/' },
  ])
})

test('untranslated locales are excluded when readiness manifest omits them', async () => {
  const store = manifestStore({ '/pricing/': ['en', 'fr'] })
  const expanded = await expandEnglishSitemapUrls([{ loc: 'https://capgo.app/pricing/' }], store)
  expect(expanded.some((entry) => entry.loc.includes('/de/'))).toBe(false)
})

test('without a translation store only canonical English URLs are listed', async () => {
  const expanded = await expandEnglishSitemapUrls([{ loc: 'https://capgo.app/pricing/' }], undefined)
  expect(expanded).toHaveLength(1)
  expect(expanded[0].loc).toBe('https://capgo.app/pricing/')
  expect(expanded[0].links?.map((link) => link.lang)).toEqual(['en', 'x-default'])
})

test('absoluteLocaleUrl normalizes paths with trailing slashes', () => {
  expect(absoluteLocaleUrl(ORIGIN, 'fr', '/pricing/')).toBe('https://capgo.app/fr/pricing/')
  expect(absoluteLocaleUrl(ORIGIN, 'en', '/pricing/')).toBe('https://capgo.app/pricing/')
})