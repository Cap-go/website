import { expect, test } from 'bun:test'
import { translationReadinessManifestKey, type TranslationStoreReader } from '../../../shared/translationReadiness'
import { handleWebSitemap0 } from './sitemap'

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

test('worker serves expanded sitemap-0.xml with hreflang alternates', async () => {
  const assets = {
    async fetch() {
      return new Response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/pricing/</loc></url></urlset>', {
        status: 200,
        headers: { 'Content-Type': 'application/xml' },
      })
    },
  }
  const response = await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), {
    ASSETS: assets,
    TRANSLATION_STORE: manifestStore({ '/pricing/': ['en', 'fr'] }),
  })
  expect(response?.status).toBe(200)
  const xml = await response?.text()
  expect(xml).toContain('<loc>https://capgo.app/fr/pricing/</loc>')
  expect(xml).toContain('hreflang="fr"')
  expect(xml).toContain('hreflang="x-default"')
})