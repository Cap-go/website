import { expect, test } from 'bun:test'
import { persistedExpandedSitemapObjectKey } from './sitemapDeployScope'
import {
  PERSISTED_SITEMAP_METADATA_BUILD_ID,
  PERSISTED_SITEMAP_METADATA_SHA,
  PERSISTED_SITEMAP_METADATA_WRITTEN_AT,
  PERSISTED_SITEMAP_TTL_MS,
  readPersistedExpandedSitemap,
  writePersistedExpandedSitemap,
} from './sitemapPersistence'
import type { TranslationStoreObject, TranslationStoreReader } from './translationReadiness'

const SAMPLE_XML =
  '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/fr/pricing/</loc><xhtml:link rel="alternate" hreflang="fr" href="https://capgo.app/fr/pricing/"/></url></urlset>'

const PROD_SCOPE = { environmentId: 'prod', buildId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }
const PROD_KEY = persistedExpandedSitemapObjectKey(PROD_SCOPE)
const OTHER_BUILD_SCOPE = { environmentId: 'prod', buildId: 'ffffffff-ffff-ffff-ffff-ffffffffffff' }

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
      return object && key === PROD_KEY ? object : null
    },
    async put(key: string, value: string, options?: { customMetadata?: Record<string, string> }) {
      if (key !== PROD_KEY) return
      puts += 1
      object = { text: async () => value, customMetadata: options?.customMetadata }
    },
  }
  return { store, putCount: () => puts }
}

test('writePersistedExpandedSitemap skips duplicate content hash', async () => {
  const mem = memoryStore()
  expect(await writePersistedExpandedSitemap(mem.store, PROD_SCOPE, SAMPLE_XML)).toBe('written')
  expect(await writePersistedExpandedSitemap(mem.store, PROD_SCOPE, SAMPLE_XML)).toBe('skipped-unchanged')
  expect(mem.putCount()).toBe(1)
})

test('writePersistedExpandedSitemap skips when persisted object is younger than TTL', async () => {
  const mem = memoryStore({
    body: '<urlset><loc>https://capgo.app/old/</loc></urlset>',
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_SHA]: 'different',
      [PERSISTED_SITEMAP_METADATA_WRITTEN_AT]: String(Date.now() - 60_000),
      [PERSISTED_SITEMAP_METADATA_BUILD_ID]: PROD_SCOPE.buildId,
    },
  })
  const result = await writePersistedExpandedSitemap(mem.store, PROD_SCOPE, SAMPLE_XML)
  expect(result).toBe('skipped-fresh')
  expect(mem.putCount()).toBe(0)
})

test('writePersistedExpandedSitemap writes when object is stale', async () => {
  const mem = memoryStore({
    body: '<urlset><loc>https://capgo.app/old/</loc></urlset>',
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_SHA]: 'different',
      [PERSISTED_SITEMAP_METADATA_WRITTEN_AT]: String(Date.now() - PERSISTED_SITEMAP_TTL_MS - 1),
      [PERSISTED_SITEMAP_METADATA_BUILD_ID]: PROD_SCOPE.buildId,
    },
  })
  const result = await writePersistedExpandedSitemap(mem.store, PROD_SCOPE, SAMPLE_XML)
  expect(result).toBe('written')
  expect(mem.putCount()).toBe(1)
})

test('readPersistedExpandedSitemap rejects metadata build id mismatch', async () => {
  const mem = memoryStore({
    body: SAMPLE_XML,
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_BUILD_ID]: PROD_SCOPE.buildId,
    },
  })
  expect(await readPersistedExpandedSitemap(mem.store, PROD_SCOPE)).toBe(SAMPLE_XML)
  expect(await readPersistedExpandedSitemap(mem.store, OTHER_BUILD_SCOPE)).toBeNull()
})

test('readPersistedExpandedSitemap rejects wrong build id on the same object key', async () => {
  const mem = memoryStore({
    body: SAMPLE_XML,
    customMetadata: {
      [PERSISTED_SITEMAP_METADATA_BUILD_ID]: OTHER_BUILD_SCOPE.buildId,
    },
  })
  expect(await readPersistedExpandedSitemap(mem.store, PROD_SCOPE)).toBeNull()
})