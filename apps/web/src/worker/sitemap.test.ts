import { afterEach, expect, test } from 'bun:test'
import { persistedExpandedSitemapObjectKey } from '../../../shared/sitemapDeployScope'
import { PERSISTED_SITEMAP_METADATA_BUILD_ID } from '../../../shared/sitemapPersistence'
import { manifestReadinessStore } from '../../../shared/test/manifestReadinessStore'
import { handleWebSitemap0, resetSitemapRevalidateCoalescingForTesting, testSitemapDeployScope } from './sitemap'

const ORIGIN = 'https://capgo.app'
const SAMPLE_SITEMAP =
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/pricing/</loc></url></urlset>'

const PERSISTED_SAMPLE = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/fr/pricing/</loc><xhtml:link rel="alternate" hreflang="fr" href="https://capgo.app/fr/pricing/"/></url></urlset>`

const TEST_BUILD_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const PROD_SCOPE = { environmentId: 'prod', buildId: TEST_BUILD_ID }
const PROD_KEY = persistedExpandedSitemapObjectKey(PROD_SCOPE)

function sitemapTestEnv(extra: Record<string, unknown> = {}) {
  return {
    SITEMAP_SCOPE_ENV: 'prod',
    WORKER_VERSION_METADATA: { id: TEST_BUILD_ID },
    ...extra,
  }
}

afterEach(() => {
  resetSitemapRevalidateCoalescingForTesting()
})

function mockAssets() {
  return {
    async fetch(request: Request) {
      expect(request.method).toBe('GET')
      return new Response(SAMPLE_SITEMAP, { status: 200, headers: { 'Content-Type': 'application/xml' } })
    },
  }
}

function mockCtx(waitUntilTasks?: Promise<unknown>[]) {
  return {
    waitUntil(promise: Promise<unknown>) {
      if (waitUntilTasks) waitUntilTasks.push(promise)
      else void promise
    },
  }
}

test('prod and preview scopes use different durable sitemap keys', () => {
  const prod = testSitemapDeployScope(new Request('https://capgo.app/sitemap-0.xml'), sitemapTestEnv() as never)
  const preview = testSitemapDeployScope(
    new Request('https://pr-9-capgo-website.digitalshift-ee.workers.dev/sitemap-0.xml'),
    sitemapTestEnv({ SITEMAP_SCOPE_ENV: 'preview/pr-9', WORKER_VERSION_METADATA: { id: '11111111-2222-3333-4444-555555555555' } }) as never,
  )
  expect(persistedExpandedSitemapObjectKey(prod)).not.toBe(persistedExpandedSitemapObjectKey(preview))
})

test('worker serves expanded sitemap-0.xml with hreflang alternates', async () => {
  const response = await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), {
    ...sitemapTestEnv(),
    ASSETS: mockAssets(),
    TRANSLATION_STORE: manifestReadinessStore(ORIGIN, { '/pricing/': ['en', 'fr'] }),
  } as never)
  expect(response?.status).toBe(200)
  const xml = await response?.text()
  expect(xml).toContain('<loc>https://capgo.app/fr/pricing/</loc>')
  expect(xml).toContain('hreflang="fr"')
  expect(xml).toContain('hreflang="x-default"')
})

test('worker falls back to static sitemap when persisted R2 read throws', async () => {
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml'),
    {
      ...sitemapTestEnv(),
      ASSETS: mockAssets(),
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PROD_KEY) throw new Error('r2 unavailable')
          return null
        },
      },
    } as never,
    mockCtx(),
  )
  expect(await response?.text()).toBe(SAMPLE_SITEMAP)
})

test('worker serves persisted sitemap when client sends static If-None-Match', async () => {
  const conditionalAssets = {
    async fetch(request: Request) {
      if (request.headers.get('If-None-Match')) return new Response(null, { status: 304 })
      return new Response(SAMPLE_SITEMAP, { status: 200, headers: { 'Content-Type': 'application/xml' } })
    },
  }
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml', { headers: { 'If-None-Match': '"static-sitemap"' } }),
    {
      ...sitemapTestEnv(),
      ASSETS: conditionalAssets,
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PROD_KEY) {
            return {
              text: async () => PERSISTED_SAMPLE,
              customMetadata: { [PERSISTED_SITEMAP_METADATA_BUILD_ID]: TEST_BUILD_ID },
            }
          }
          return null
        },
      },
    } as never,
    mockCtx(),
  )
  expect(await response?.text()).toBe(PERSISTED_SAMPLE)
})

test('worker coalesces concurrent sitemap revalidations', async () => {
  resetSitemapRevalidateCoalescingForTesting()
  let assetFetches = 0
  const assets = {
    async fetch(request: Request) {
      assetFetches += 1
      expect(request.method).toBe('GET')
      return new Response(SAMPLE_SITEMAP, { status: 200, headers: { 'Content-Type': 'application/xml' } })
    },
  }
  const waitUntilTasks: Promise<unknown>[] = []
  const env = {
    ...sitemapTestEnv(),
    ASSETS: assets,
    TRANSLATION_STORE: {
      async get(key: string) {
        if (key === PROD_KEY) {
          return {
            text: async () => PERSISTED_SAMPLE,
            customMetadata: { [PERSISTED_SITEMAP_METADATA_BUILD_ID]: TEST_BUILD_ID },
          }
        }
        return null
      },
    },
  }
  const ctx = mockCtx(waitUntilTasks)
  await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), env as never, ctx)
  await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), env as never, ctx)
  await Promise.all(waitUntilTasks)
  expect(assetFetches).toBe(1)
})

test('worker serves durable R2 expansion before static asset on cold edge cache', async () => {
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml'),
    {
      ...sitemapTestEnv(),
      ASSETS: mockAssets(),
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PROD_KEY) {
            return {
              text: async () => PERSISTED_SAMPLE,
              customMetadata: { [PERSISTED_SITEMAP_METADATA_BUILD_ID]: TEST_BUILD_ID },
            }
          }
          return null
        },
      },
    } as never,
    mockCtx(),
  )
  expect(await response?.text()).toBe(PERSISTED_SAMPLE)
})

test('worker serves persisted sitemap when static asset fetch fails', async () => {
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml'),
    {
      ...sitemapTestEnv(),
      ASSETS: {
        async fetch() {
          return new Response('unavailable', { status: 503 })
        },
      },
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PROD_KEY) {
            return {
              text: async () => PERSISTED_SAMPLE,
              customMetadata: { [PERSISTED_SITEMAP_METADATA_BUILD_ID]: TEST_BUILD_ID },
            }
          }
          return null
        },
      },
    } as never,
    mockCtx(),
  )
  expect(await response?.text()).toBe(PERSISTED_SAMPLE)
})

test('worker falls back to static sitemap when expansion exceeds the time budget', async () => {
  const hangStore = {
    async get(key: string): Promise<{ text(): Promise<string> } | null> {
      if (key === PROD_KEY) return null
      return new Promise(() => {})
    },
  }
  const started = Date.now()
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml'),
    {
      ...sitemapTestEnv(),
      ASSETS: mockAssets(),
      TRANSLATION_STORE: hangStore,
    } as never,
  )
  const elapsed = Date.now() - started
  expect(elapsed).toBeGreaterThan(1700)
  expect(elapsed).toBeLessThan(2500)
  expect(response?.status).toBe(200)
  expect(await response?.text()).toBe(SAMPLE_SITEMAP)
})

test('worker answers HEAD for sitemap-0.xml without an empty urlset error', async () => {
  const response = await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml', { method: 'HEAD' }), {
    ...sitemapTestEnv(),
    ASSETS: mockAssets(),
    TRANSLATION_STORE: manifestReadinessStore(ORIGIN, { '/pricing/': ['en', 'fr'] }),
  } as never)
  expect(response?.status).toBe(200)
  expect(response?.headers.get('Content-Type')).toContain('application/xml')
  expect(await response?.text()).toBe('')
})