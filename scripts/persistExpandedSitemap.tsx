import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expandEnglishSitemapUrls, parseSitemapUrlsetXml, renderSitemapUrlsetXml } from '../apps/shared/sitemapI18n'
import { resolveSitemapBuildId, type SitemapDeployScope } from '../apps/shared/sitemapDeployScope'
import { writePersistedExpandedSitemap } from '../apps/shared/sitemapPersistence'
import { TRANSLATED_LOCALES, type TranslationStoreReader } from '../apps/shared/translationReadiness'
import { createNodeTranslationStoreFromEnv } from './sitemapR2Store'

const ORIGIN = 'https://capgo.app'

function dryRunEnabled(argv: string[]): boolean {
  if (argv.includes('--dry-run')) return true
  return process.env.SITEMAP_PERSIST_DRY_RUN === '1'
}

function persistenceScopeFromEnv(): SitemapDeployScope {
  const environmentId = process.env.SITEMAP_SCOPE_ENV?.trim() || 'prod'
  const configuredBuildId = process.env.SITEMAP_BUILD_ID?.trim()
  if (!configuredBuildId && environmentId === 'prod' && !dryRunEnabled(process.argv.slice(2))) {
    console.error('SITEMAP_BUILD_ID is required for production R2 writes and must match the active Worker version id.')
    process.exit(1)
  }
  return {
    environmentId,
    buildId: resolveSitemapBuildId(configuredBuildId ? { id: configuredBuildId } : null, configuredBuildId || 'seed-local'),
  }
}

function countLocaleLocs(locs: string[]): Record<string, number> {
  const counts = Object.fromEntries(TRANSLATED_LOCALES.map((locale) => [locale, 0])) as Record<string, number>
  for (const loc of locs) {
    const first = new URL(loc).pathname.split('/').filter(Boolean)[0]
    if (first && first in counts) counts[first] += 1
  }
  return counts
}

export function summarizeExpandedSitemap(body: string): {
  total_locs: number
  hreflang_attributes: number
  locale_counts: Record<string, number>
  uncompressed_utf8_bytes: number
} {
  const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  return {
    total_locs: locs.length,
    hreflang_attributes: (body.match(/hreflang=/g) ?? []).length,
    locale_counts: countLocaleLocs(locs),
    uncompressed_utf8_bytes: Buffer.byteLength(body, 'utf8'),
  }
}

export async function expandSitemapFromStaticAsset(
  staticXml: string,
  store: TranslationStoreReader,
): Promise<{ body: string; summary: ReturnType<typeof summarizeExpandedSitemap> }> {
  const englishUrls = parseSitemapUrlsetXml(staticXml)
  const expanded = await expandEnglishSitemapUrls(englishUrls, store, { concurrency: 48 })
  const body = await renderSitemapUrlsetXml(ORIGIN, expanded)
  return { body, summary: summarizeExpandedSitemap(body) }
}

async function main(): Promise<void> {
  const dryRun = dryRunEnabled(process.argv.slice(2))
  const distPath = resolve('apps/web/dist/sitemap-0.xml')
  const staticXml = readFileSync(distPath, 'utf8')
  const store = createNodeTranslationStoreFromEnv()
  if (!store) {
    console.error('TRANSLATION_STORE unavailable (set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN)')
    process.exit(1)
  }
  let body: string
  let summary: ReturnType<typeof summarizeExpandedSitemap>
  try {
    ;({ body, summary } = await expandSitemapFromStaticAsset(staticXml, store))
  } catch (error) {
    console.error('Sitemap expansion aborted (readiness manifest read failed):', error)
    process.exit(1)
  }
  if (dryRun) {
    console.log(JSON.stringify({ dry_run: true, persisted: false, ...summary }, null, 2))
    return
  }
  const scope = persistenceScopeFromEnv()
  const writeDecision = await writePersistedExpandedSitemap(store, scope, body)
  const persisted = writeDecision === 'written' || writeDecision === 'skipped-unchanged'
  console.log(JSON.stringify({ dry_run: false, persisted, write_decision: writeDecision, sitemap_scope: scope, ...summary }, null, 2))
}

await main()