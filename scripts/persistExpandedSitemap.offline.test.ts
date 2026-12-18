import { expect, test } from 'bun:test'
import { expandEnglishSitemapUrls, parseSitemapUrlsetXml, renderSitemapUrlsetXml } from '../apps/shared/sitemapI18n'
import { manifestReadinessStore } from '../apps/shared/test/manifestReadinessStore'

const ORIGIN = 'https://capgo.app'

test('offline dry-run expansion path exercises build, counts, and hreflang without Cloudflare secrets', async () => {
  const staticXml =
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/pricing/</loc></url><url><loc>https://capgo.app/docs/</loc></url></urlset>'
  const store = manifestReadinessStore(ORIGIN, {
    '/pricing/': ['en', 'fr', 'de'],
    '/docs/': ['en'],
  })
  const expanded = await expandEnglishSitemapUrls(parseSitemapUrlsetXml(staticXml), store)
  const body = await renderSitemapUrlsetXml(ORIGIN, expanded)
  const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
  expect(locs.length).toBeGreaterThan(2)
  expect(body.match(/hreflang=/g)?.length).toBeGreaterThan(0)
  expect(body).toContain('hreflang="fr"')
})