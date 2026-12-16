import { expect, test } from 'bun:test'
import {
  PERSISTED_EXPANDED_SITEMAP_KEY,
  PERSISTED_SITEMAP_METADATA_SHA,
  PERSISTED_SITEMAP_METADATA_WRITTEN_AT,
  PERSISTED_SITEMAP_TTL_MS,
  writePersistedExpandedSitemap,
} from './sitemapPersistence'
import type { TranslationStoreObject, TranslationStoreReader } from './translationReadiness'

const SAMPLE_XML =
  '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/fr/pricing/</loc><xhtml:link rel="alternate" hreflang="fr" href="https://capgo.app/fr/pricing/"/></url></urlset>'

function memoryStore(initial?: { body: string; customMetadata?: Record<string, string> }): {
  store: TranslationStoreReader
  putCount: () => number
} {
  let object: TranslationStoreObject | null = initial
    ? {
        text: async () => initial.body,
        customMetadata: initial.customMetadata,
      }
    : null
  let puts = 0
  const store: TranslationStoreReader = {
    async get(key: string) {
      if (key !== PERSISTED_EXPANDED_SITEMAP_KEY) return null
      return object
    },
    async put(key: string, value: string, options?: { customMetadata?: Record<string, string> }) {
      if (key !== PERSISTED_EXPANDED_SITEMAP_KEY) return
      puts += 1
      object = { text: async () => value, customMetadata: options?.customMetadata }
    },
  }
  return { store, putCount: () => puts }
}

test('writePersistedExpandedSitemap skips duplicate content hash', async () => {
  const mem = memoryStore()
  expect(await writePersistedExpandedSitemap(mem.store, SAMPLE_XML)).toBe('written')
  expect(await writePersistedExpandedSitemap(mem.store, SAMPLE_XML)).toBe('skipped-unchanged')
  expect(mem.putCount()).toBe(1)
})

test('writePersistedExpandedSitemap skips when persisted object is younger than TTL', async () => {
  const mem = memoryStore({
    body: '<urlset><loc>https://capgo.app/old/</loc></urlset>',
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_SHA]: 'different',
      [PERSISTED_SITEMAP_METADATA_WRITTEN_AT]: String(Date.now() - 60_000),
    },
  })
  const result = await writePersistedExpandedSitemap(mem.store, SAMPLE_XML)
  expect(result).toBe('skipped-fresh')
  expect(mem.putCount()).toBe(0)
})

test('writePersistedExpandedSitemap writes when object is stale', async () => {
  const mem = memoryStore({
    body: '<urlset><loc>https://capgo.app/old/</loc></urlset>',
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_SHA]: 'different',
      [PERSISTED_SITEMAP_METADATA_WRITTEN_AT]: String(Date.now() - PERSISTED_SITEMAP_TTL_MS - 1),
    },
  })
  const result = await writePersistedExpandedSitemap(mem.store, SAMPLE_XML)
  expect(result).toBe('written')
  expect(mem.putCount()).toBe(1)
})