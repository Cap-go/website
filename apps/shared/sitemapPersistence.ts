import { persistedExpandedSitemapObjectKey, type SitemapDeployScope } from './sitemapDeployScope'
import type { TranslationStoreReader } from './translationReadiness'

/** @deprecated Use `persistedExpandedSitemapObjectKey(resolveSitemapDeployScope(...))` instead. */
export { LEGACY_PERSISTED_EXPANDED_SITEMAP_KEY as PERSISTED_EXPANDED_SITEMAP_KEY } from './sitemapDeployScope'

export const PERSISTED_SITEMAP_METADATA_SHA = 'contentSha256'
export const PERSISTED_SITEMAP_METADATA_WRITTEN_AT = 'writtenAtMs'
export const PERSISTED_SITEMAP_METADATA_BUILD_ID = 'workerBuildId'

/** Matches edge cache TTL for expanded sitemap (`SITEMAP_CACHE_SECONDS` in worker). */
export const PERSISTED_SITEMAP_TTL_MS = 21_600_000

export function isPersistedExpandedSitemapXml(xml: string): boolean {
  return xml.includes('<urlset') && (xml.includes('hreflang=') || xml.includes('xhtml:link'))
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function readPersistedExpandedSitemap(store: TranslationStoreReader, scope: SitemapDeployScope): Promise<string | null> {
  const key = persistedExpandedSitemapObjectKey(scope)
  const object = await store.get(key)
  if (!object) return null
  const metadata = object.customMetadata
  const storedBuildId = metadata?.[PERSISTED_SITEMAP_METADATA_BUILD_ID]
  if (storedBuildId && storedBuildId !== scope.buildId) return null
  const text = await object.text()
  return text.length > 0 && isPersistedExpandedSitemapXml(text) ? text : null
}

export type PersistedSitemapWriteResult = 'written' | 'skipped-unchanged' | 'skipped-fresh' | 'skipped-no-put'

export async function shouldSkipPersistedExpandedSitemapWrite(
  store: TranslationStoreReader,
  scope: SitemapDeployScope,
  xml: string,
  now = Date.now(),
): Promise<PersistedSitemapWriteResult> {
  if (!store.put) return 'skipped-no-put'
  const key = persistedExpandedSitemapObjectKey(scope)
  const sha = await sha256Hex(xml)
  const existing = await store.get(key)
  const metadata = existing?.customMetadata
  if (!metadata) return 'written'
  if (metadata[PERSISTED_SITEMAP_METADATA_BUILD_ID] && metadata[PERSISTED_SITEMAP_METADATA_BUILD_ID] !== scope.buildId) return 'written'
  if (metadata[PERSISTED_SITEMAP_METADATA_SHA] === sha) return 'skipped-unchanged'
  const writtenAt = Number(metadata[PERSISTED_SITEMAP_METADATA_WRITTEN_AT] ?? 0)
  if (writtenAt > 0 && now - writtenAt < PERSISTED_SITEMAP_TTL_MS) return 'skipped-fresh'
  return 'written'
}

export async function writePersistedExpandedSitemap(
  store: TranslationStoreReader,
  scope: SitemapDeployScope,
  xml: string,
): Promise<PersistedSitemapWriteResult> {
  const decision = await shouldSkipPersistedExpandedSitemapWrite(store, scope, xml)
  if (decision !== 'written') return decision
  if (!store.put) return 'skipped-no-put'
  const key = persistedExpandedSitemapObjectKey(scope)
  const sha = await sha256Hex(xml)
  await store.put(key, xml, {
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_SHA]: sha,
      [PERSISTED_SITEMAP_METADATA_WRITTEN_AT]: String(Date.now()),
      [PERSISTED_SITEMAP_METADATA_BUILD_ID]: scope.buildId,
    },
  })
  return 'written'
}