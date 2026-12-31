import { expect, test } from 'bun:test'
import { manifestReadinessStore } from './test/manifestReadinessStore'
import { absoluteLocaleUrl, expandEnglishSitemapUrls, hreflangLinksForReadyLocales } from './sitemapI18n'

const ORIGIN = 'https://capgo.app'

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
  const store = manifestReadinessStore(ORIGIN, {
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
  const store = manifestReadinessStore(ORIGIN, { '/pricing/': ['en', 'fr'] })
  const expanded = await expandEnglishSitemapUrls([{ loc: 'https://capgo.app/pricing/' }], store)
  expect(expanded.some((entry) => entry.loc.includes('/de/'))).toBe(false)
})

test('re-expanding an already localized sitemap does not multiply URL clusters', async () => {
  const store = manifestReadinessStore(ORIGIN, { '/pricing/': ['en', 'fr'] })
  const first = await expandEnglishSitemapUrls([{ loc: 'https://capgo.app/pricing/' }], store)
  const second = await expandEnglishSitemapUrls(first, store)
  expect(second.map((entry) => entry.loc).sort()).toEqual(first.map((entry) => entry.loc).sort())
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

test('expandEnglishSitemapUrls stops scheduling manifest reads after first failure', async () => {
  let manifestReads = 0
  const store = {
    async get() {
      manifestReads += 1
      throw new Error('manifest read failed')
    },
  }
  const urls = [
    { loc: 'https://capgo.app/a/' },
    { loc: 'https://capgo.app/b/' },
    { loc: 'https://capgo.app/c/' },
    { loc: 'https://capgo.app/d/' },
  ]
  await expect(expandEnglishSitemapUrls(urls, store, { concurrency: 2 })).rejects.toThrow('manifest read failed')
  expect(manifestReads).toBeLessThan(urls.length)
})