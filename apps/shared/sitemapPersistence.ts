import { TRANSLATION_CACHE_VERSION, type TranslationStoreReader } from './translationReadiness'

export const PERSISTED_EXPANDED_SITEMAP_KEY = `sitemap/${TRANSLATION_CACHE_VERSION}/sitemap-0-expanded.xml`

export const PERSISTED_SITEMAP_METADATA_SHA = 'contentSha256'
export const PERSISTED_SITEMAP_METADATA_WRITTEN_AT = 'writtenAtMs'

/** Matches edge cache TTL for expanded sitemap (`SITEMAP_CACHE_SECONDS` in worker). */
export const PERSISTED_SITEMAP_TTL_MS = 21_600_000

export function isPersistedExpandedSitemapXml(xml: string): boolean {
  return xml.includes('<urlset') && (xml.includes('hreflang=') || xml.includes('xhtml:link'))
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function readPersistedExpandedSitemap(store: TranslationStoreReader): Promise<string | null> {
  const object = await store.get(PERSISTED_EXPANDED_SITEMAP_KEY)
  if (!object) return null
  const text = await object.text()
  return text.length > 0 && isPersistedExpandedSitemapXml(text) ? text : null
}

export type PersistedSitemapWriteResult = 'written' | 'skipped-unchanged' | 'skipped-fresh' | 'skipped-no-put'

export async function shouldSkipPersistedExpandedSitemapWrite(
  store: TranslationStoreReader,
  xml: string,
  now = Date.now(),
): Promise<PersistedSitemapWriteResult> {
  if (!store.put) return 'skipped-no-put'
  const sha = await sha256Hex(xml)
  const existing = await store.get(PERSISTED_EXPANDED_SITEMAP_KEY)
  const metadata = existing?.customMetadata
  if (!metadata) return 'written'
  if (metadata[PERSISTED_SITEMAP_METADATA_SHA] === sha) return 'skipped-unchanged'
  const writtenAt = Number(metadata[PERSISTED_SITEMAP_METADATA_WRITTEN_AT] ?? 0)
  if (writtenAt > 0 && now - writtenAt < PERSISTED_SITEMAP_TTL_MS) return 'skipped-fresh'
  return 'written'
}

export async function writePersistedExpandedSitemap(store: TranslationStoreReader, xml: string): Promise<PersistedSitemapWriteResult> {
  const decision = await shouldSkipPersistedExpandedSitemapWrite(store, xml)
  if (decision !== 'written') return decision
  if (!store.put) return 'skipped-no-put'
  const sha = await sha256Hex(xml)
  await store.put(PERSISTED_EXPANDED_SITEMAP_KEY, xml, {
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_SHA]: sha,
      [PERSISTED_SITEMAP_METADATA_WRITTEN_AT]: String(Date.now()),
    },
  })
  return 'written'
}