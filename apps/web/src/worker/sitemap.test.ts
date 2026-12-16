import { afterEach, expect, test } from 'bun:test'
import { PERSISTED_EXPANDED_SITEMAP_KEY } from '../../../shared/sitemapPersistence'
import { manifestReadinessStore } from '../../../shared/test/manifestReadinessStore'
import { handleWebSitemap0, resetSitemapRevalidateCoalescingForTesting } from './sitemap'

const ORIGIN = 'https://capgo.app'
const SAMPLE_SITEMAP =
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/pricing/</loc></url></urlset>'

const PERSISTED_SAMPLE = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://capgo.app/fr/pricing/</loc><xhtml:link rel="alternate" hreflang="fr" href="https://capgo.app/fr/pricing/"/></url></urlset>`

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

test('worker serves expanded sitemap-0.xml with hreflang alternates', async () => {
  const response = await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), {
    ASSETS: mockAssets(),
    TRANSLATION_STORE: manifestReadinessStore(ORIGIN, { '/pricing/': ['en', 'fr'] }),
  })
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
      ASSETS: mockAssets(),
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PERSISTED_EXPANDED_SITEMAP_KEY) throw new Error('r2 unavailable')
          return null
        },
      },
    },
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
      ASSETS: conditionalAssets,
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PERSISTED_EXPANDED_SITEMAP_KEY) return { text: async () => PERSISTED_SAMPLE }
          return null
        },
      },
    },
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
    ASSETS: assets,
    TRANSLATION_STORE: {
      async get(key: string) {
        if (key === PERSISTED_EXPANDED_SITEMAP_KEY) return { text: async () => PERSISTED_SAMPLE }
        return null
      },
    },
  }
  const ctx = mockCtx(waitUntilTasks)
  await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), env, ctx)
  await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), env, ctx)
  await Promise.all(waitUntilTasks)
  expect(assetFetches).toBe(1)
})

test('worker serves durable R2 expansion before static asset on cold edge cache', async () => {
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml'),
    {
      ASSETS: mockAssets(),
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PERSISTED_EXPANDED_SITEMAP_KEY) return { text: async () => PERSISTED_SAMPLE }
          return null
        },
      },
    },
    mockCtx(),
  )
  expect(await response?.text()).toBe(PERSISTED_SAMPLE)
})

test('worker serves persisted sitemap when static asset fetch fails', async () => {
  const response = await handleWebSitemap0(
    new Request('https://capgo.app/sitemap-0.xml'),
    {
      ASSETS: {
        async fetch() {
          return new Response('unavailable', { status: 503 })
        },
      },
      TRANSLATION_STORE: {
        async get(key: string) {
          if (key === PERSISTED_EXPANDED_SITEMAP_KEY) return { text: async () => PERSISTED_SAMPLE }
          return null
        },
      },
    },
    mockCtx(),
  )
  expect(await response?.text()).toBe(PERSISTED_SAMPLE)
})

test('worker falls back to static sitemap when expansion exceeds the time budget', async () => {
  const hangStore = {
    async get(key: string): Promise<{ text(): Promise<string> } | null> {
      if (key === PERSISTED_EXPANDED_SITEMAP_KEY) return null
      return new Promise(() => {})
    },
  }
  const started = Date.now()
  const response = await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml'), {
    ASSETS: mockAssets(),
    TRANSLATION_STORE: hangStore,
  })
  const elapsed = Date.now() - started
  expect(elapsed).toBeGreaterThan(1700)
  expect(elapsed).toBeLessThan(2500)
  expect(response?.status).toBe(200)
  expect(await response?.text()).toBe(SAMPLE_SITEMAP)
})

test('worker answers HEAD for sitemap-0.xml without an empty urlset error', async () => {
  const response = await handleWebSitemap0(new Request('https://capgo.app/sitemap-0.xml', { method: 'HEAD' }), {
    ASSETS: mockAssets(),
    TRANSLATION_STORE: manifestReadinessStore(ORIGIN, { '/pricing/': ['en', 'fr'] }),
  })
  expect(response?.status).toBe(200)
  expect(response?.headers.get('Content-Type')).toContain('application/xml')
  expect(await response?.text()).toBe('')
})