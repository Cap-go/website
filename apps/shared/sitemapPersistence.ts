import { TRANSLATION_CACHE_VERSION, type TranslationStoreReader } from './translationReadiness'

export const PERSISTED_EXPANDED_SITEMAP_KEY = `sitemap/${TRANSLATION_CACHE_VERSION}/sitemap-0-expanded.xml`

export function isPersistedExpandedSitemapXml(xml: string): boolean {
  return xml.includes('<urlset') && (xml.includes('hreflang=') || xml.includes('xhtml:link'))
}

export async function readPersistedExpandedSitemap(store: TranslationStoreReader): Promise<string | null> {
  const object = await store.get(PERSISTED_EXPANDED_SITEMAP_KEY)
  if (!object) return null
  const text = await object.text()
  return text.length > 0 && isPersistedExpandedSitemapXml(text) ? text : null
}

export async function writePersistedExpandedSitemap(store: TranslationStoreReader, xml: string): Promise<void> {
  if (!store.put) return
  await store.put(PERSISTED_EXPANDED_SITEMAP_KEY, xml)
}