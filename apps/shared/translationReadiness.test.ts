import { expect, test } from 'bun:test'
import worker, { __translationWorkerTest } from '../translation-worker/src/index'
import {
  invalidateIsolateTranslationReadiness,
  isReadyTranslation,
  readyTranslationLocales,
  rewriteReadyAlternates,
  storedTranslationPageKey,
  TRANSLATION_CACHE_VERSION,
  translationReadinessCacheKey,
  translationReadinessManifestKey,
  updateTranslationReadinessManifest,
  readyLocalesForSitemapListing,
  withTranslationReadiness,
  type TranslationStorePutOptions,
  type TranslationStoreReader,
} from './translationReadiness'

const url = new URL('https://capgo.app/docs/guide/')
const frenchUrl = new URL('https://capgo.app/fr/docs/guide/')
const french = {
  cacheVersion: TRANSLATION_CACHE_VERSION,
  locale: 'fr',
  status: 200,
  bodyEncoding: 'text',
  headers: [['content-type', 'text/html']],
  body: '<html lang="fr"><head><link rel="canonical" href="https://capgo.app/fr/docs/guide/" /></head><body>Guide en français</body></html>',
}

test('only successful, indexable, self-canonical translations are ready', () => {
  expect(isReadyTranslation(french, frenchUrl, 'fr')).toBe(true)
  for (const patch of [
    { status: 404 },
    { status: 301 },
    { cacheVersion: 'old' },
    { bodyEncoding: 'base64' },
    { body: french.body.replace('lang="fr"', 'lang="en"') },
    { body: french.body.replace('/fr/docs/', '/docs/') },
    { body: french.body.replace('</head>', '<meta name="robots" content="noindex,follow"></head>') },
    {
      headers: [
        ['content-type', 'text/html'],
        ['X-Robots-Tag', 'noindex'],
      ],
    },
    {
      headers: [
        ['content-type', 'text/html'],
        ['X-Capgo-Translation-Fallback', 'temporary-english-canonical'],
      ],
    },
  ])
    expect(isReadyTranslation({ ...french, ...patch }, frenchUrl, 'fr')).toBe(false)
})

test('readiness finds existing R2 pages and emits identical reciprocal HTML links', async () => {
  const key = await storedTranslationPageKey(frenchUrl.toString(), 'fr')
  expect(key).toBe(await __translationWorkerTest.translationStoreKey('pages', frenchUrl, 'fr'))
  let reads = 0
  const store = {
    get: async (candidate: string) => {
      reads++
      return candidate === key ? { text: async () => JSON.stringify(french) } : null
    },
  }
  const cached = new Map<string, Response>()
  const cache = {
    match: async (request: Request) => cached.get(request.url)?.clone(),
    put: async (request: Request, response: Response) => {
      cached.set(request.url, response)
    },
  } as Cache
  const locales = await readyTranslationLocales(store, url, cache)
  expect(locales).toEqual(['en', 'fr'])
  // Cold legacy page without a manifest: 1 manifest miss + 8 locale page probes.
  expect(reads).toBe(9)
  expect(await readyTranslationLocales(store, frenchUrl, cache)).toEqual(locales)
  expect(reads).toBe(9)
  const original =
    '<html><head><link href="/feed.xml" rel="alternate" type="application/rss+xml"><link rel="alternate" hreflang="ja" href="/ja/docs/guide/"></head><body>Keep this</body></html>'
  const english = rewriteReadyAlternates(original, url, locales)
  expect(english).toBe(rewriteReadyAlternates(original, frenchUrl, locales))
  expect(english).toContain('application/rss+xml')
  expect(english).not.toContain('hreflang="ja"')
  expect(english).toContain('hreflang="fr" href="https://capgo.app/fr/docs/guide/"')
  expect(english).toContain('<body>Keep this</body>')
})

test('storage failures fail closed and are not cached', async () => {
  let writes = 0
  const locales = await readyTranslationLocales(
    {
      get: async () => {
        throw new Error('R2 unavailable')
      },
    },
    url,
    {
      match: async () => undefined,
      put: async () => {
        writes++
      },
    } as unknown as Cache,
  )
  expect(locales).toEqual(['en'])
  expect(writes).toBe(0)
})

test('internal English source reads stay deterministic and do not recurse into readiness checks', async () => {
  const source = '<html><head></head><body>English source</body></html>'
  const response = await withTranslationReadiness(
    new Request(url, { headers: { 'X-Capgo-Skip-AI-Crawler-Tracking': '1' } }),
    new Response(source, { headers: { 'Content-Type': 'text/html' } }),
    {
      get: async () => {
        throw new Error('Must not read R2')
      },
    },
  )
  expect(await response.text()).toBe(source)
})

test('English response removes speculative links and stale entity headers', async () => {
  const response = await withTranslationReadiness(
    new Request(url),
    new Response('<html><head><link rel="alternate" hreflang="ja" href="/ja/docs/guide/"></head></html>', {
      headers: { 'Content-Type': 'text/html', ETag: 'old', 'Content-Length': '10' },
    }),
  )
  expect(response.headers.get('ETag')).toBeNull()
  expect(response.headers.get('Content-Length')).toBeNull()
  expect(await response.text()).not.toContain('hreflang="ja"')
})

test('canonical aliases use the canonical path and preserve private caching', async () => {
  const response = await withTranslationReadiness(
    new Request('https://capgo.app/index.html'),
    new Response('<html><head><link rel="canonical" href="https://capgo.app/"></head></html>', {
      headers: { 'Content-Type': 'text/html', 'Cache-Control': 'private, no-store', 'Content-Encoding': 'gzip' },
    }),
  )
  const html = await response.text()
  expect(html).toContain('hreflang="en" href="https://capgo.app/"')
  expect(html).not.toContain('hreflang="en" href="https://capgo.app/index.html/')
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(response.headers.get('Content-Encoding')).toBeNull()
})

test('noindex pages and preview hosts skip R2 reads and hreflang injection', async () => {
  const failStore = {
    get: async () => {
      throw new Error('Must not read R2 for noindex or preview host')
    },
  }
  const noindexHtml = '<html><head><meta name="robots" content="noindex, follow"></head><body>Noindex</body></html>'
  const noindexMetaRes = await withTranslationReadiness(
    new Request('https://capgo.app/featured/'),
    new Response(noindexHtml, { headers: { 'Content-Type': 'text/html' } }),
    failStore,
  )
  expect(await noindexMetaRes.text()).not.toContain('hreflang=')

  const noindexHeaderRes = await withTranslationReadiness(
    new Request('https://capgo.app/featured/'),
    new Response('<html><head></head><body>Noindex</body></html>', { headers: { 'Content-Type': 'text/html', 'X-Robots-Tag': 'noindex' } }),
    failStore,
  )
  expect(await noindexHeaderRes.text()).not.toContain('hreflang=')

  const previewRes = await withTranslationReadiness(
    new Request('https://pr-123-capgo-website.digitalshift-ee.workers.dev/pricing/'),
    new Response('<html><head></head><body>Preview</body></html>', { headers: { 'Content-Type': 'text/html' } }),
    failStore,
  )
  expect(await previewRes.text()).not.toContain('hreflang=')
})

test('readiness caches R2 probes for 6 hours at the edge and in isolate memory until invalidated', async () => {
  const key = await storedTranslationPageKey(frenchUrl.toString(), 'fr')
  let reads = 0
  let cacheMatches = 0
  const store = {
    get: async (candidate: string) => {
      reads++
      return candidate === key ? { text: async () => JSON.stringify(french) } : null
    },
  }
  const cached = new Map<string, Response>()
  const cache = {
    match: async (request: Request) => {
      cacheMatches++
      return cached.get(request.url)?.clone()
    },
    put: async (request: Request, response: Response) => {
      cached.set(request.url, response)
    },
  } as Cache

  expect(await readyTranslationLocales(store, url, cache)).toEqual(['en', 'fr'])
  expect(reads).toBe(9)
  expect(cacheMatches).toBe(1)
  expect(cached.get(translationReadinessCacheKey(url).url)?.headers.get('Cache-Control')).toBe('public, max-age=21600')

  // Subsequent lookups within the isolate TTL skip both Cache API and R2.
  expect(await readyTranslationLocales(store, frenchUrl, cache)).toEqual(['en', 'fr'])
  expect(reads).toBe(9)
  expect(cacheMatches).toBe(1)

  // Invalidating isolate readiness falls back to the 6-hour edge cache before R2.
  invalidateIsolateTranslationReadiness(store, url)
  expect(await readyTranslationLocales(store, url, cache)).toEqual(['en', 'fr'])
  expect(reads).toBe(9)
  expect(cacheMatches).toBe(2)
})

function createConditionalR2Store(initial: Record<string, string> = {}) {
  let version = 0
  const objects = new Map<string, { value: string; etag: string }>()
  for (const [key, value] of Object.entries(initial)) {
    objects.set(key, { value, etag: `etag-${++version}` })
  }
  const stats = { gets: 0, puts: 0, rejectedPuts: 0, deletes: 0 }
  const store: TranslationStoreReader = {
    get: async (key: string) => {
      stats.gets++
      const entry = objects.get(key)
      if (!entry) return null
      return { text: async () => entry.value, etag: entry.etag }
    },
    put: async (key: string, value: string, options?: TranslationStorePutOptions) => {
      stats.puts++
      const existing = objects.get(key)
      if (options?.onlyIf?.etagDoesNotMatch === '*' && existing) {
        stats.rejectedPuts++
        return null
      }
      if (options?.onlyIf?.etagMatches !== undefined && existing?.etag !== options.onlyIf.etagMatches) {
        stats.rejectedPuts++
        return null
      }
      const etag = `etag-${++version}`
      objects.set(key, { value, etag })
      return { etag }
    },
    delete: async (key: string) => {
      stats.deletes++
      objects.delete(key)
    },
  }
  return { store, objects, stats }
}

test('readiness manifest turns cold POP misses into a single R2 GET and lazily backfills legacy pages', async () => {
  const frenchKey = await storedTranslationPageKey(frenchUrl.toString(), 'fr')
  const manifestKey = await translationReadinessManifestKey(url)
  const { store, objects, stats } = createConditionalR2Store({
    [frenchKey]: JSON.stringify(french),
  })

  // First POP: manifest misses, probes 8 pages, and lazily backfills the manifest.
  expect(await readyTranslationLocales(store, url)).toEqual(['en', 'fr'])
  expect(stats.gets).toBe(9)
  expect(stats.puts).toBe(1)
  expect(objects.has(manifestKey)).toBe(true)

  // Second POP (cold isolate, empty edge cache): single tiny manifest GET, 0 page GETs.
  invalidateIsolateTranslationReadiness(store, url)
  const getsBeforeWarmManifest = stats.gets
  const putsBeforeWarmManifest = stats.puts
  expect(await readyTranslationLocales(store, frenchUrl)).toEqual(['en', 'fr'])
  expect(stats.gets - getsBeforeWarmManifest).toBe(1)
  expect(stats.puts - putsBeforeWarmManifest).toBe(0)
})

test('manifest updates preserve legacy locales, skip redundant PUTs, and handle deletes cleanly', async () => {
  const germanUrl = new URL('https://capgo.app/de/docs/guide/')
  const german = {
    ...french,
    locale: 'de',
    body: '<html lang="de"><head><link rel="canonical" href="https://capgo.app/de/docs/guide/" /></head><body>Anleitung</body></html>',
  }
  const germanKey = await storedTranslationPageKey(germanUrl.toString(), 'de')
  const manifestKey = await translationReadinessManifestKey(url)
  const { store, objects, stats } = createConditionalR2Store({
    [germanKey]: JSON.stringify(german),
  })

  // Removing a locale when no manifest exists still creates an authoritative manifest
  // (excluding that locale while preserving legacy ready locales) so an overlapping cold
  // reader backfill cannot resurrect the purged locale.
  expect(await updateTranslationReadinessManifest(store, url, 'fr', false)).toBe(true)
  expect(JSON.parse(objects.get(manifestKey)!.value).locales).toEqual(['en', 'de'])
  const putsAfterRemoveInit = stats.puts

  // Repeated non-ready update on an existing manifest skips writing (0 R2 PUTs).
  expect(await updateTranslationReadinessManifest(store, url, 'fr', false)).toBe(false)
  expect(stats.puts).toBe(putsAfterRemoveInit)

  // Marking French ready updates the manifest while keeping existing German.
  expect(await updateTranslationReadinessManifest(store, frenchUrl, 'fr', true)).toBe(true)
  expect(JSON.parse(objects.get(manifestKey)!.value).locales).toEqual(['en', 'de', 'fr'])
  const putsAfterInit = stats.puts

  // Refreshing an already-ready locale skips writing the manifest (0 R2 PUTs).
  expect(await updateTranslationReadinessManifest(store, frenchUrl, 'fr', true)).toBe(false)
  expect(stats.puts).toBe(putsAfterInit)

  // Purging French removes it from the manifest while keeping German.
  expect(await updateTranslationReadinessManifest(store, frenchUrl, 'fr', false)).toBe(true)
  expect(JSON.parse(objects.get(manifestKey)!.value).locales).toEqual(['en', 'de'])
})

test('cold readiness probe overlapping a purge cannot resurrect a purged locale', async () => {
  const frenchKey = await storedTranslationPageKey(frenchUrl.toString(), 'fr')
  const manifestKey = await translationReadinessManifestKey(url)
  const {
    store: baseStore,
    objects,
    stats,
  } = createConditionalR2Store({
    [frenchKey]: JSON.stringify(french),
  })

  // Reader starts cold before any manifest exists, reads French before deletion,
  // then the purge deletes French and updates the manifest before the reader backfills.
  let purgedDuringProbe = false
  const racingStore: TranslationStoreReader = {
    get: async (key: string) => {
      const result = await baseStore.get(key)
      if (!purgedDuringProbe && key === frenchKey) {
        purgedDuringProbe = true
        await baseStore.delete?.(frenchKey)
        await updateTranslationReadinessManifest(baseStore, frenchUrl, 'fr', false)
      }
      return result
    },
    put: baseStore.put,
    delete: baseStore.delete,
  }

  await readyTranslationLocales(racingStore, url)
  expect(stats.rejectedPuts).toBeGreaterThanOrEqual(1)
  expect(JSON.parse(objects.get(manifestKey)!.value).locales).toEqual(['en'])

  // Subsequent cold readers must not see the purged French locale.
  invalidateIsolateTranslationReadiness(baseStore, url)
  expect(await readyTranslationLocales(baseStore, url)).toEqual(['en'])
})

test('concurrent manifest updates retry on ETag conflict without losing locales', async () => {
  const manifestKey = await translationReadinessManifestKey(url)
  const {
    store: baseStore,
    objects,
    stats,
  } = createConditionalR2Store({
    [manifestKey]: JSON.stringify({ locales: ['en'], updatedAt: 1 }),
  })

  // Barrier so both concurrent writers read the exact same initial ETag before either writes.
  let initialReads = 0
  let releaseBarrier: (() => void) | undefined
  const barrier = new Promise<void>((resolve) => {
    releaseBarrier = resolve
  })
  const racingStore: TranslationStoreReader = {
    get: async (key: string) => {
      const obj = await baseStore.get(key)
      if (key === manifestKey && initialReads < 2) {
        initialReads++
        if (initialReads === 2) releaseBarrier?.()
        await barrier
      }
      return obj
    },
    put: baseStore.put,
    delete: baseStore.delete,
  }

  const [deChanged, frChanged] = await Promise.all([
    updateTranslationReadinessManifest(racingStore, url, 'de', true),
    updateTranslationReadinessManifest(racingStore, url, 'fr', true),
  ])

  expect(deChanged).toBe(true)
  expect(frChanged).toBe(true)
  expect(stats.rejectedPuts).toBeGreaterThanOrEqual(1)
  expect(JSON.parse(objects.get(manifestKey)!.value).locales).toEqual(['en', 'de', 'fr'])
})

test('stale reader backfill cannot overwrite a concurrent translation write', async () => {
  const manifestKey = await translationReadinessManifestKey(url)
  const { store: baseStore, objects, stats } = createConditionalR2Store()

  // Reader probes before French exists; French finishes and writes the manifest before the reader backfills.
  let wroteFrenchDuringProbe = false
  const racingStore: TranslationStoreReader = {
    get: async (key: string) => {
      const result = await baseStore.get(key)
      if (!wroteFrenchDuringProbe && key.startsWith('pages/')) {
        wroteFrenchDuringProbe = true
        await updateTranslationReadinessManifest(baseStore, frenchUrl, 'fr', true)
      }
      return result
    },
    put: baseStore.put,
    delete: baseStore.delete,
  }

  await readyTranslationLocales(racingStore, url)
  expect(stats.rejectedPuts).toBeGreaterThanOrEqual(1)
  expect(JSON.parse(objects.get(manifestKey)!.value).locales).toEqual(['en', 'fr'])
})

test('manifest update throws when CAS retries are exhausted so queue jobs retry', async () => {
  const manifestKey = await translationReadinessManifestKey(url)
  const alwaysContendingStore: TranslationStoreReader = {
    get: async (key: string) =>
      key === manifestKey
        ? {
            text: async () => JSON.stringify({ locales: ['en'], updatedAt: 1 }),
            etag: 'stale-etag',
          }
        : null,
    put: async () => null,
  }
  await expect(updateTranslationReadinessManifest(alwaysContendingStore, frenchUrl, 'fr', true)).rejects.toThrow(/exhausted retries/i)
})

test('readyLocalesForSitemapListing propagates manifest body read failures', async () => {
  const store: TranslationStoreReader = {
    get: async () => ({
      text: async () => {
        throw new Error('R2 read truncated')
      },
    }),
    put: async () => null,
    delete: async () => {},
  }
  await expect(readyLocalesForSitemapListing(store, url)).rejects.toThrow(/R2 read truncated/)
})

test('readyLocalesForSitemapListing treats malformed manifest JSON as English-only', async () => {
  const store: TranslationStoreReader = {
    get: async () => ({
      text: async () => 'not-json',
    }),
    put: async () => null,
    delete: async () => {},
  }
  await expect(readyLocalesForSitemapListing(store, url)).resolves.toEqual(['en'])
})

test('the localized agent directory redirect is reversible and old MCP translations fall back to English', async () => {
  const request = new Request('https://capgo.app/fr/agents/?ref=guide')
  const env = {
    WEB: {
      fetch: async (probe: Request) => {
        expect(probe.method).toBe('HEAD')
        expect(new URL(probe.url).pathname).toBe('/agents/')
        return new Response(null, { headers: { 'X-Capgo-Agent-Directory': 'mcp' } })
      },
    },
  } as Parameters<typeof worker.fetch>[1]
  const redirect = await worker.fetch(request, env)
  expect(redirect.status).toBe(301)
  expect(redirect.headers.get('Location')).toBe('/fr/mcp/?ref=guide')
  expect(redirect.headers.get('Cache-Control')).toContain('no-store')

  const destination = new URL(redirect.headers.get('Location')!, request.url)
  for (const state of ['HIT', 'STALE'] as const) {
    for (const isHead of [false, true]) {
      const cached = new Response('<a href="/fr/agents/">Agents</a>', { headers: { 'Content-Type': 'text/html' } })
      const response = await __translationWorkerTest.serveTranslatedCachedPage(env, destination, 'fr', cached, state, isHead)
      expect(response.status).toBe(302)
      expect(response.headers.get('Location')).toBe('/mcp/?ref=guide')
      expect(response.headers.get('Cache-Control')).toContain('no-store')
      expect(response.body).toBeNull()
    }
  }
  const updated = new Response('<section id="agents"></section>', { headers: { 'Content-Type': 'text/html' } })
  const head = await __translationWorkerTest.serveTranslatedCachedPage(env, destination, 'fr', updated, 'HIT', true)
  expect(head.status).toBe(200)
  expect(head.body).toBeNull()
})

test('localized directory waits for the web deployment and survives a web rollback', async () => {
  const env = { WEB: { fetch: async () => new Response(null) } } as unknown as Parameters<typeof worker.fetch>[1]
  for (const method of ['GET', 'HEAD']) {
    const response = await worker.fetch(new Request('https://capgo.app/de/agents/?ref=guide', { method }), env)
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe('/agents/?ref=guide')
    expect(response.headers.get('Cache-Control')).toContain('no-store')
  }
})

test('localized pricing gets its experiment variant after the shared translation cache', async () => {
  const originalCaches = globalThis.caches
  const cachedUrls: string[] = []
  const puts: string[] = []
  let html =
    '<html lang="fr"><head><link rel="canonical" href="https://capgo.app/fr/pricing/" /></head><body><div data-pricing-exp-root data-pricing-exp="control"><div data-pricing-exp-only="modular_pricing" hidden>Modules</div></div></body></html>'
  Object.assign(globalThis, {
    caches: {
      default: {
        match: async (request: Request) => {
          if (!request.url.includes('__capgo_translation_cache')) return undefined
          cachedUrls.push(request.url)
          return new Response(html, { headers: { 'Content-Type': 'text/html', 'X-Capgo-Translated-At': String(Date.now()) } })
        },
        put: async (_request: Request, response: Response) => void puts.push(await response.text()),
      },
    },
  })
  try {
    const env = { TRANSLATION_STORE: { get: async () => null, head: async () => null, put: async () => null } } as unknown as Parameters<typeof worker.fetch>[1]
    const visit = (query: string, extra = {}, page = 'pricing') => worker.fetch(new Request(`https://capgo.app/fr/${page}/${query}`), { ...env, ...extra })

    const treatment = await visit('?pricing_exp=modular_pricing')
    expect(treatment.headers.get('Cache-Control')).toBe('private, no-store')
    expect(treatment.headers.get('X-Capgo-Pricing-Exp')).toBe('modular_pricing')
    expect(await treatment.text()).not.toContain('data-pricing-exp-only="modular_pricing" hidden')

    const disabled = await (await visit('?pricing_exp=modular_pricing', { PRICING_EXP_DISABLED: '1' })).text()
    expect(disabled).toContain('<meta name="capgo-pricing-exp-status" content="disabled">')
    expect(disabled).toContain('data-pricing-exp-only="modular_pricing" hidden')

    // Every variant shares one cached translation, and nothing personalized is written back to it.
    expect(new Set(cachedUrls).size).toBe(1)
    expect(cachedUrls[0]).not.toContain('pricing_exp')

    // The kill switch reaches localized register pages too, and only then.
    const statusMeta = '<meta name="capgo-pricing-exp-status" content="disabled">'
    expect(await (await visit('', { PRICING_EXP_DISABLED: '1' }, 'register')).text()).toContain(statusMeta)
    expect(await (await visit('', {}, 'register')).text()).not.toContain(statusMeta)
    expect(puts.join('')).not.toContain('capgo-pricing-exp-')

    // A translation cached before the experiment shows both groups the same page, so neither is marked.
    html = '<html lang="fr"><head><link rel="canonical" href="https://capgo.app/fr/pricing/" /></head><body><div class="product-hero">Forfaits</div></body></html>'
    for (const variant of ['modular_pricing', 'control']) {
      const stale = await visit(`?pricing_exp=${variant}`)
      expect(stale.headers.get('X-Capgo-Pricing-Exp')).toBe(variant)
      expect(await stale.text()).not.toContain('capgo-pricing-exp-variant')
    }
  } finally {
    Object.assign(globalThis, { caches: originalCaches })
  }
})

test('language links in a shared translated page never carry the ignored query params of the visitor who generated it', async () => {
  const originalCaches = globalThis.caches
  const links = '<a id="language_en" data-language="en" href="/">English</a><a id="language_de" data-language="de" href="/de/">Deutsch</a>'
  const generate = async (generatedBy: string) => {
    const edge = new Map<string, Response>()
    const stored = new Map<string, string>()
    const jobs: unknown[] = []
    Object.assign(globalThis, {
      caches: {
        default: {
          match: async (key: Request) => edge.get(key.url)?.clone(),
          put: async (key: Request, response: Response) => void edge.set(key.url, response.clone()),
          delete: async (key: Request) => edge.delete(key.url),
        },
      },
    })
    const env = {
      AI: {
        run: async (_model: string, input: { messages: Array<{ content: string }> }) => {
          const { text, items } = JSON.parse(input.messages.at(-1)!.content) as { text?: string; items?: Array<{ id: string; text: string }> }
          if (text) return { response: `Traduit ${text}` }
          return { response: JSON.stringify({ translations: Object.fromEntries(items!.map((item) => [item.id, `Traduit ${item.text}`])) }) }
        },
      },
      WEB: {
        fetch: async () =>
          new Response(`<!doctype html><html lang="en"><head><title>Create account</title></head><body><h1>Create account</h1>${links}</body></html>`, {
            headers: { 'Content-Type': 'text/html' },
          }),
      },
      TRANSLATION_QUEUE: { send: async (job: unknown) => void jobs.push(job) },
      TRANSLATION_STORE: {
        get: async (key: string) => (stored.has(key) ? { etag: 'a', text: async () => stored.get(key)! } : null),
        put: async (key: string, value: string) => void stored.set(key, value),
        delete: async (key: string) => void stored.delete(key),
      },
    } as unknown as Parameters<typeof worker.fetch>[1]
    await worker.fetch(new Request(generatedBy), env)
    expect(jobs).toHaveLength(1)
    await worker.queue({ messages: [{ body: jobs[0] }] } as unknown as Parameters<typeof worker.queue>[0], env)
    // Rewrites the stored page the way an older render left it, with the generating visitor's query in the links.
    const pollute = (query: string) => {
      for (const [key, value] of stored) {
        if (!value.includes('data-language')) continue
        const page = JSON.parse(value) as { body: string }
        const body = page.body.replace(/(data-language="[^"]*" href="[^"?]*)[^"]*"/g, `$1?${query}"`)
        expect(body).not.toBe(page.body)
        stored.set(key, JSON.stringify({ ...page, body }))
      }
    }
    const visitPage = async (visit: string, dropEdge = false) => {
      if (dropEdge) edge.clear()
      const response = await worker.fetch(new Request(visit), env)
      expect(response.headers.get('X-Capgo-Translation-Cache')).toBe('HIT')
      const html = await response.text()
      expect(html).toContain('<html lang="fr"')
      return ['en', 'de'].map((locale) => html.match(new RegExp(`data-language="${locale}" href="([^"]*)"`))?.[1]?.replaceAll('&amp;', '&'))
    }
    return Object.assign(visitPage, { pollute })
  }
  __translationWorkerTest.seedSitemapPathsForTest('all')
  try {
    // plan is not a selection param: it has its own cache entry and stays in the links.
    const register = await generate('https://capgo.app/fr/register/?plan=team&pricing_exp=modular_pricing&scale=hyper&addons=custom_domain&interval=yearly')
    const clean = ['/register/?plan=team', '/de/register/?plan=team']
    // The generating visitor, another selection, and no selection at all, from the edge cache and from R2.
    for (const query of ['&pricing_exp=modular_pricing&scale=hyper&addons=custom_domain&interval=yearly', '&pricing_exp=modular_pricing&scale=starter&interval=monthly', '']) {
      for (const dropEdge of [false, true]) expect(await register(`https://capgo.app/fr/register/?plan=team${query}`, dropEdge)).toEqual(clean)
    }

    // The override is ignored in the cache key everywhere, so one visitor's override must not reach others on pricing either.
    const pricing = await generate('https://capgo.app/fr/pricing/?pricing_exp=modular_pricing')
    expect(await pricing('https://capgo.app/fr/pricing/')).toEqual(['/pricing/', '/de/pricing/'])

    // Cache busters: whoever generated the page, plain and busted requests get the same clean links from edge and R2.
    for (const generatedBy of ['?cb=123', '?q=a%20b&cb=123&utm_source=x', '']) {
      const blog = await generate(`https://capgo.app/fr/blog/${generatedBy}`)
      const kept = generatedBy.includes('q=') ? 'q=a+b' : ''
      const expected = ['/blog/', '/de/blog/'].map((path) => (kept ? `${path}?${kept}` : path))
      for (const query of [kept, `${kept}&cb=456`, `nocache=1&${kept}`]) {
        for (const dropEdge of [false, true]) expect(await blog(`https://capgo.app/fr/blog/?${query}`, dropEdge)).toEqual(expected)
      }
      // A page stored by an older render is repaired when served, then again from the edge copy.
      blog.pollute('cb=123')
      for (const dropEdge of [true, false]) expect(await blog(`https://capgo.app/fr/blog/?${kept}`, dropEdge)).toEqual(expected)
    }
  } finally {
    __translationWorkerTest.seedSitemapPathsForTest(null)
    Object.assign(globalThis, { caches: originalCaches })
  }
})
