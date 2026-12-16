import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expandEnglishSitemapUrls, parseSitemapUrlsetXml, renderSitemapUrlsetXml } from '../apps/shared/sitemapI18n'
import { writePersistedExpandedSitemap } from '../apps/shared/sitemapPersistence'
import { createNodeTranslationStoreFromEnv } from './sitemapR2Store'

const ORIGIN = 'https://capgo.app'

async function main(): Promise<void> {
  const distPath = resolve('apps/web/dist/sitemap-0.xml')
  const staticXml = readFileSync(distPath, 'utf8')
  const englishUrls = parseSitemapUrlsetXml(staticXml)
  const store = createNodeTranslationStoreFromEnv()
  if (!store) {
    console.error('TRANSLATION_STORE unavailable (set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN)')
    process.exit(1)
  }
  let expanded: Awaited<ReturnType<typeof expandEnglishSitemapUrls>>
  try {
    expanded = await expandEnglishSitemapUrls(englishUrls, store, { concurrency: 48 })
  } catch (error) {
    console.error('Sitemap expansion aborted (readiness manifest read failed):', error)
    process.exit(1)
  }
  const body = await renderSitemapUrlsetXml(ORIGIN, expanded)
  await writePersistedExpandedSitemap(store, body)
  const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  console.log(JSON.stringify({ persisted: true, total_locs: locs.length, hreflang: (body.match(/hreflang=/g) ?? []).length }, null, 2))
}

await main()