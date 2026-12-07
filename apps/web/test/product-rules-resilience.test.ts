import { afterEach, describe, expect, test } from 'bun:test'
import { countPublishedAdvisories, getJson, resolveReleases } from '../../../scripts/fetch-transparency'
import { collectUrls, parseSinceTimestamp } from '../../../scripts/indexnow'
import distribWorker from '../../distrib-worker/src/index'
import outrankWorker from '../../outrank-worker/src/index'
import { postJson } from '../src/scripts/tool-client'
import { askCapgo, extractQueryTerms, parseSignupPrefill, resetDocsCache, searchPlugins } from '../src/webmcp/tools'
import { cachedJsonResponse } from '../src/worker/cached-json'

const originalFetch = globalThis.fetch
const originalCaches = globalThis.caches

afterEach(() => {
  globalThis.fetch = originalFetch
  globalThis.caches = originalCaches
  resetDocsCache()
})

describe('cached-json resilience', () => {
  test('serves freshly loaded JSON even when Cache.put fails transiently', async () => {
    const failingCache = {
      match: async () => undefined,
      put: async () => {
        throw new Error('Cache storage temporarily unavailable')
      },
      delete: async () => false,
    }
    globalThis.caches = { default: failingCache } as unknown as CacheStorage

    const response = await cachedJsonResponse(
      new Request('https://capgo.app/live-update-metrics.json'),
      '/live-update-metrics.json',
      60,
      async () => ({ success_rate: 99.8, updated_at: '2026-12-07T00:00:00Z' }),
      'metrics unavailable',
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ success_rate: 99.8, updated_at: '2026-12-07T00:00:00Z' })
  })

  test('returns 503 when loader returns undefined instead of caching non-string JSON', async () => {
    globalThis.caches = {} as CacheStorage
    const response = await cachedJsonResponse(
      new Request('https://capgo.app/builder-metrics.json'),
      '/builder-metrics.json',
      60,
      async () => undefined,
      'builder metrics unavailable',
    )
    expect(response.status).toBe(503)
  })
})

describe('webhook workers resilience', () => {
  test('distrib-worker rejects oversized bodies before JSON parsing and attaches timeout signal to GitHub dispatch', async () => {
    const oversizedReq = new Request('https://distrib.example/webhook', {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret-token',
        'content-type': 'application/json',
      },
      body: 'x'.repeat(1_000_005),
    })
    const oversizedRes = await distribWorker.fetch(oversizedReq, {
      DISTRIB_ACCESS_TOKEN: 'secret-token',
      PERSONAL_ACCESS_TOKEN: 'gh-token',
      GITHUB_OWNER: 'Cap-go',
      GITHUB_REPO: 'website',
    })
    expect(oversizedRes.status).toBe(413)

    let receivedSignal: AbortSignal | null | undefined
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      receivedSignal = init?.signal
      return new Response(null, { status: 204 })
    }) as unknown as typeof fetch

    const validReq = new Request('https://distrib.example/webhook', {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        event_type: 'publish_articles',
        data: { articles: [{ title: 'Hello', content_markdown: 'Body text' }] },
      }),
    })
    const validRes = await distribWorker.fetch(validReq, {
      DISTRIB_ACCESS_TOKEN: 'secret-token',
      PERSONAL_ACCESS_TOKEN: 'gh-token',
      GITHUB_OWNER: 'Cap-go',
      GITHUB_REPO: 'website',
    })
    expect(validRes.status).toBe(202)
    expect(receivedSignal).toBeInstanceOf(AbortSignal)
  })

  test('outrank-worker rejects oversized bodies before JSON parsing and attaches timeout signal to GitHub dispatch', async () => {
    const oversizedReq = new Request('https://outrank.example/webhook', {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret-token',
        'content-type': 'application/json',
      },
      body: 'x'.repeat(1_000_005),
    })
    const oversizedRes = await outrankWorker.fetch(oversizedReq, {
      OUTRANK_ACCESS_TOKEN: 'secret-token',
      PERSONAL_ACCESS_TOKEN: 'gh-token',
      GITHUB_OWNER: 'Cap-go',
      GITHUB_REPO: 'website',
    })
    expect(oversizedRes.status).toBe(413)

    let receivedSignal: AbortSignal | null | undefined
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      receivedSignal = init?.signal
      return new Response(null, { status: 204 })
    }) as unknown as typeof fetch

    const validReq = new Request('https://outrank.example/webhook', {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        event_type: 'publish_articles',
        data: { articles: [{ title: 'Hello', content_markdown: 'Body text' }] },
      }),
    })
    const validRes = await outrankWorker.fetch(validReq, {
      OUTRANK_ACCESS_TOKEN: 'secret-token',
      PERSONAL_ACCESS_TOKEN: 'gh-token',
      GITHUB_OWNER: 'Cap-go',
      GITHUB_REPO: 'website',
    })
    expect(validRes.status).toBe(202)
    expect(receivedSignal).toBeInstanceOf(AbortSignal)
  })
})

describe('webmcp tools resilience', () => {
  test('falls back to extracted tokens when stop-word filtering empties the query', () => {
    expect(extractQueryTerms('What is Capgo?')).toEqual(['what', 'is', 'capgo'])
    expect(extractQueryTerms('capgo')).toEqual(['capgo'])
    expect(extractQueryTerms('How to use live updates with Capgo')).toEqual(['live', 'updates'])
  })

  test('validates corrupt or non-object signup prefill safely', () => {
    expect(parseSignupPrefill('{not-json')).toBeNull()
    expect(parseSignupPrefill('[]')).toBeNull()
    expect(parseSignupPrefill('null')).toBeNull()
    expect(parseSignupPrefill(JSON.stringify({ email: '  dev@example.com  ' }))).toEqual({ email: 'dev@example.com' })
  })

  test('ask_capgo degrades gracefully if /llms-full.txt fails while /llms.txt succeeds, and attaches timeout signals', async () => {
    const signals: Array<AbortSignal | null | undefined> = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal)
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/llms.txt') {
        return new Response('# Capgo\nCapgo ships live updates for Capacitor apps.\n', { status: 200 })
      }
      return new Response('Upstream error', { status: 503 })
    }) as unknown as typeof fetch
    ;(globalThis as unknown as { location?: { origin: string } }).location = { origin: 'https://capgo.app' }

    const result = (await askCapgo.execute({ question: 'What is Capgo?' })) as { matches: Array<{ title: string }> }
    expect(result.matches.length).toBeGreaterThan(0)
    expect(signals.every((signal) => signal instanceof AbortSignal)).toBe(true)
  })

  test('search_capacitor_plugins attaches timeout signal and matches stop-word-only queries like capgo', async () => {
    let seenSignal: AbortSignal | null | undefined
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenSignal = init?.signal
      return new Response(
        JSON.stringify({
          plugins: [
            {
              title: 'Capgo Updater',
              packageName: '@capgo/capacitor-updater',
              description: 'OTA live updates',
              searchText: 'capgo updater ota live updates',
              urls: { capgo: 'https://capgo.app/plugins/updater/' },
            },
          ],
        }),
        { status: 200 },
      )
    }) as unknown as typeof fetch
    ;(globalThis as unknown as { location?: { origin: string } }).location = { origin: 'https://capgo.app' }

    const result = (await searchPlugins.execute({ query: 'capgo' })) as { plugins: Array<{ packageName: string }> }
    expect(seenSignal).toBeInstanceOf(AbortSignal)
    expect(result.plugins).toHaveLength(1)
    expect(result.plugins[0].packageName).toBe('@capgo/capacitor-updater')
  })
})

describe('tool-client postJson timeout', () => {
  test('attaches an AbortSignal timeout and reports a clear timeout message', async () => {
    let seenSignal: AbortSignal | null | undefined
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      seenSignal = init?.signal
      throw new DOMException('The operation timed out.', 'TimeoutError')
    }) as unknown as typeof fetch

    await expect(postJson('/api/tools/test', { ok: true }, 50)).rejects.toThrow('The request timed out. Please try again.')
    expect(seenSignal).toBeInstanceOf(AbortSignal)
  })
})

describe('fetch-transparency & indexnow script guardrails', () => {
  test('fetch-transparency attaches timeout signal, detects cyclic pagination, and rejects empty releases without cache', async () => {
    let seenSignal: AbortSignal | null | undefined
    const cyclicFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenSignal = init?.signal
      const url = typeof input === 'string' ? input : input.toString()
      return new Response(JSON.stringify([{ severity: 'high' }]), {
        status: 200,
        headers: { link: `<${url}>; rel="next"` },
      })
    }) as unknown as typeof fetch

    await expect(countPublishedAdvisories('Cap-go/capgo', cyclicFetch)).rejects.toThrow('Cyclic pagination detected')
    expect(seenSignal).toBeInstanceOf(AbortSignal)

    const pageFetch = (async () => new Response('[]', { status: 200 })) as unknown as typeof fetch
    await getJson('https://api.github.com/repos/Cap-go/capgo/releases', pageFetch)

    const fallback = resolveReleases([], [{ repo: 'Cap-go/capgo.app', tag: '1.0.0', url: 'https://example.com', publishedAt: '2026-12-01T00:00:00Z' }])
    expect(fallback).toHaveLength(1)
    expect(() => resolveReleases([], [])).toThrow('GitHub returned 0 stable releases')
  })

  test('indexnow rejects empty, zero, and negative day arguments and reports failed child sitemaps', async () => {
    expect(parseSinceTimestamp('all', 1_000_000)).toBeUndefined()
    expect(parseSinceTimestamp('2', 2 * 24 * 60 * 60 * 1000)).toBe(0)
    expect(() => parseSinceTimestamp('')).toThrow('Invalid days argument')
    expect(() => parseSinceTimestamp('0')).toThrow('Invalid days argument')
    expect(() => parseSinceTimestamp('-5')).toThrow('Invalid days argument')
    expect(() => parseSinceTimestamp('abc')).toThrow('Invalid days argument')

    let seenSignal: AbortSignal | null | undefined
    const failingChildFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenSignal = init?.signal
      const url = typeof input === 'string' ? input : input.toString()
      if (url.endsWith('sitemap-index.xml')) {
        return new Response('<sitemapindex><sitemap><loc>https://capgo.app/sitemap-0.xml</loc></sitemap></sitemapindex>', { status: 200 })
      }
      return new Response('error', { status: 503 })
    }) as unknown as typeof fetch

    const result = await collectUrls('https://capgo.app/sitemap-index.xml', new Set(), failingChildFetch)
    expect(seenSignal).toBeInstanceOf(AbortSignal)
    expect(result.urls).toEqual([])
    expect(result.failures).toHaveLength(1)
  })
})
