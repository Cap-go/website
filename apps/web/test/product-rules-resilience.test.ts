import { afterEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { checkImageUrl, checkImagesInSrcFolder } from '../../../scripts/check_image_links.js'
import { checkSitemapUrls } from '../../../scripts/check_sitemap_404.js'
import { fetchCredits, fetchStoreTop } from '../../../scripts/fetch-build-data'
import { countPublishedAdvisories, getJson, resolveReleases } from '../../../scripts/fetch-transparency'
import { collectUrls, parseSinceTimestamp } from '../../../scripts/indexnow'
import { collectSitemapUrls } from '../../../scripts/lib/sitemapUrls.js'
import { verifyHtmlElements } from '../../../scripts/verify_missing_html_elements.js'
import { getPublicGithubReleases, normalizeGithubReleases } from '../src/lib/publicGithubReleases'
import { handleToolApiRequest } from '../src/lib/tools/api'
import { decodePayload } from '../src/lib/tools/udid'
import { postJson } from '../src/scripts/tool-client'
import { applySignupPrefill, askCapgo, extractQueryTerms, parseSignupPrefill, resetDocsCache, searchPlugins, startSignup } from '../src/webmcp/tools'
import { proxyAgentAuthRequest } from '../src/worker/agent-auth-proxy'
import { cachedJsonResponse } from '../src/worker/cached-json'
import { handlePublicMcp } from '../src/worker/public-mcp'
import { handleReadmeBanner } from '../src/worker/readme-banner'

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

  test('signup focuses the next field and preserves an existing email', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
    let focused = ''
    const email = { value: '', validity: { valid: true }, dispatchEvent() {}, focus() { focused = 'email' } }
    const password = { value: '', invalid: false, getAttribute() { return String(this.invalid) }, focus() { focused = 'password' } }
    const form = { querySelector: (selector: string) => selector === '#email' ? email : password }
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { getElementById: () => form } })
    try {
      expect(applySignupPrefill({})).toEqual([])
      expect(focused).toBe('email')
      expect(applySignupPrefill({ email: 'dev@example.com' })).toEqual(['email'])
      expect(focused).toBe('password')
      expect(applySignupPrefill({ email: 'other@example.com' })).toEqual([])
      expect(email.value).toBe('dev@example.com')
      password.value = 'Example123!'
      focused = 'submit'
      applySignupPrefill({})
      expect(focused).toBe('submit')
      password.invalid = true
      applySignupPrefill({})
      expect(focused).toBe('password')
      password.invalid = false
      password.value = 'incomplete'
      focused = ''
      applySignupPrefill({})
      expect(focused).toBe('password')
      email.value = 'dev@localhost'
      applySignupPrefill({})
      expect(focused).toBe('email')
      focused = ''
      email.value = 'dev@example.com'
      email.validity.valid = false
      applySignupPrefill({})
      expect(focused).toBe('email')
    } finally {
      if (original) Object.defineProperty(globalThis, 'document', original)
      else Reflect.deleteProperty(globalThis, 'document')
    }
  })

  test('navigation only reports an email as queued after storage succeeds', async () => {
    const globals = ['document', 'location', 'sessionStorage']
    const originals = globals.map(key => Object.getOwnPropertyDescriptor(globalThis, key))
    let blocked = false
    const storage = {
      setItem() {
        if (blocked) throw new Error('Storage unavailable')
      },
    }
    try {
      Object.defineProperties(globalThis, {
        document: { configurable: true, value: { documentElement: { lang: 'en' }, getElementById: () => null } },
        location: { configurable: true, value: { origin: 'https://example.com', assign() {} } },
        sessionStorage: { configurable: true, value: storage },
      })
      const input = { email: 'dev@example.com' }
      expect(await startSignup.execute(input)).toMatchObject({ status: 'navigating', queued: ['email'], prefilled: [] })
      blocked = true
      expect(await startSignup.execute(input)).toMatchObject({ status: 'navigating', queued: [], prefilled: [] })
    } finally {
      globals.forEach((key, index) => {
        const original = originals[index]
        if (original) Object.defineProperty(globalThis, key, original)
        else Reflect.deleteProperty(globalThis, key)
      })
    }
  })

  test('ask_capgo degrades gracefully on partial failure and retries both sources on the next call', async () => {
    const signals: Array<AbortSignal | null | undefined> = []
    let fullTextAttempts = 0
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal)
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/llms.txt') {
        return new Response('# Capgo\nCapgo ships live updates for Capacitor apps.\n', { status: 200 })
      }
      fullTextAttempts += 1
      if (fullTextAttempts === 1) return new Response('Upstream error', { status: 503 })
      return new Response('# Rollbacks\nRoll back a live update with capgo bundle rollback.\n', { status: 200 })
    }) as unknown as typeof fetch
    ;(globalThis as unknown as { location?: { origin: string } }).location = { origin: 'https://capgo.app' }

    const first = (await askCapgo.execute({ question: 'What is Capgo?' })) as { matches: Array<{ title: string }> }
    expect(first.matches.length).toBeGreaterThan(0)
    expect(signals.every((signal) => signal instanceof AbortSignal)).toBe(true)

    const second = (await askCapgo.execute({ question: 'How do I rollback?' })) as { matches: Array<{ title: string }> }
    expect(fullTextAttempts).toBe(2)
    expect(second.matches.some((match) => match.title === 'Rollbacks')).toBe(true)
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

  test('reports timeout instead of invalid JSON when response.json() times out', async () => {
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError')
      },
    })) as unknown as typeof fetch

    await expect(postJson('/api/tools/test', { ok: true }, 50)).rejects.toThrow('The request timed out. Please try again.')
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

describe('round 5 worker, API, and script guardrails', () => {
  test('agent-auth-proxy returns structured 502/504 JSON on upstream failure or timeout', async () => {
    const req = new Request('https://capgo.app/agent/identity', { method: 'POST', body: '{}' })
    const failed = await proxyAgentAuthRequest(req, '/agent/identity', {
      fetch: async () => {
        throw new Error('connection reset')
      },
    })
    expect(failed.status).toBe(502)
    expect(failed.headers.get('cache-control')).toBe('no-store')
    expect(await failed.json()).toMatchObject({ error: 'temporarily_unavailable' })

    const timedOut = await proxyAgentAuthRequest(new Request('https://capgo.app/oauth2/token', { method: 'POST', body: '{}' }), '/mcp/oauth/token', undefined, (async (
      _input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal)
      const err = new Error('timed out')
      err.name = 'TimeoutError'
      throw err
    }) as unknown as typeof fetch)
    expect(timedOut.status).toBe(504)
    expect(await timedOut.json()).toMatchObject({ error: 'temporarily_unavailable' })
  })

  test('publicGithubReleases degrades gracefully on partial repo failure and sorts UTC timestamps', async () => {
    const sorted = normalizeGithubReleases([
      {
        repo: 'Cap-go/capgo.app',
        data: [
          { tag_name: 'capgo-1.0.0', html_url: 'https://x/1', published_at: '2026-10-01T10:00:00+02:00' }, // 08:00Z
          { tag_name: 'capgo-bad', html_url: 'https://x/bad', published_at: 'not-a-date' },
          { tag_name: '   ', html_url: 'https://x/blank', published_at: '2026-10-02T00:00:00Z' },
        ],
      },
      {
        repo: 'Cap-go/capacitor-updater',
        data: [{ tag_name: 'v8.0.0', html_url: 'https://x/2', published_at: '2026-10-01T09:00:00Z' }], // 09:00Z (newer than 08:00Z)
      },
    ])
    expect(sorted.map((r) => r.tag)).toEqual(['v8.0.0', 'capgo-1.0.0'])

    const partialFetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('capacitor-updater')) return new Response('upstream error', { status: 503 })
      return new Response(JSON.stringify([{ tag_name: 'capgo-2.0.0', html_url: 'https://x/2', published_at: '2026-10-05T00:00:00Z' }]), { status: 200 })
    }) as unknown as typeof fetch

    const partial = await getPublicGithubReleases({ fetch: partialFetch, now: new Date('2026-10-08T00:00:00Z') })
    expect(partial.releases.map((r) => r.tag)).toEqual(['capgo-2.0.0'])
  })

  test('public MCP survives cache read/write errors and normalizes cache key casing/whitespace', async () => {
    const env = { PUBLIC_MCP_RATE_LIMITER: { limit: async () => ({ success: true }) } }
    let fetchCalls = 0
    const fetchImpl = (async () => {
      fetchCalls++
      return Response.json({
        hits: [{ url: 'https://capgo.app/docs/live-updates/', hierarchy: { lvl1: 'Live Updates' }, content: 'Deploy OTA' }],
      })
    }) as unknown as typeof fetch

    const failingCache = {
      match: async () => {
        throw new Error('cache read failed')
      },
      put: async () => {
        throw new Error('cache write failed')
      },
    } as unknown as Cache

    const res = await handlePublicMcp(
      new Request('https://capgo.app/mcp/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'capgo_search_docs', arguments: { query: '  Live   Updates  ' } } }),
      }),
      env,
      fetchImpl,
      failingCache,
    )
    expect(res.status).toBe(200)
    const payload = await res.json()
    expect(payload.result.isError).toBeUndefined()
    expect(fetchCalls).toBe(1)

    const cacheEntries = new Map<string, Response>()
    const workingCache = {
      match: async (key: Request) => cacheEntries.get(key.url)?.clone(),
      put: async (key: Request, value: Response) => {
        cacheEntries.set(key.url, value)
      },
    } as unknown as Cache

    const callQuery = async (query: string) =>
      handlePublicMcp(
        new Request('https://capgo.app/mcp/public', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'capgo_search_docs', arguments: { query } } }),
        }),
        env,
        fetchImpl,
        workingCache,
      )

    await callQuery('Live   Updates')
    await callQuery('live updates')
    expect(fetchCalls).toBe(2)
  })

  test('tools API bounds body sizes, sends Allow on 405, and rejects empty UDID payloads', async () => {
    const disallowed = await handleToolApiRequest(
      new Request('https://capgo.app/api/tools/ios-certificate-generator', { method: 'GET' }),
      {},
      '/api/tools/ios-certificate-generator',
    )
    expect(disallowed?.status).toBe(405)
    expect(disallowed?.headers.get('Allow')).toBe('POST')

    const tooLargeSigning = await handleToolApiRequest(
      new Request('https://capgo.app/api/tools/ios-certificate-generator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.80' },
        body: JSON.stringify({ commonName: 'x'.repeat(70 * 1024) }),
      }),
      {},
      '/api/tools/ios-certificate-generator',
    )
    expect(tooLargeSigning?.status).toBe(413)

    const tooLargeCallback = await handleToolApiRequest(
      new Request('https://capgo.app/api/tools/ios-udid-finder/callback?challenge=abc', {
        method: 'POST',
        body: 'x'.repeat(260 * 1024),
      }),
      {},
      '/api/tools/ios-udid-finder/callback',
    )
    expect(tooLargeCallback?.status).toBe(413)

    const emptyUdidPlist = `<plist version="1.0"><dict><key>UDID</key><string></string><key>CHALLENGE</key><string>abc</string></dict></plist>`
    const missingUdid = await handleToolApiRequest(
      new Request('https://capgo.app/api/tools/ios-udid-finder/callback?challenge=abc', {
        method: 'POST',
        body: emptyUdidPlist,
      }),
      {},
      '/api/tools/ios-udid-finder/callback',
    )
    expect(missingUdid?.status).toBe(400)

    expect(decodePayload(Buffer.from('{}', 'utf8').toString('base64url'))).toBeNull()
    expect(decodePayload(Buffer.from('123', 'utf8').toString('base64url'))).toBeNull()
  })

  test('TransparencySection, security-scanner, and AppleRejectionStoriesListing guard hydration and copy races', () => {
    const transparencySrc = readFileSync(new URL('../src/components/TransparencySection.astro', import.meta.url), 'utf8')
    expect(transparencySrc).toContain('AbortSignal.timeout')
    expect(transparencySrc).toContain('Number.isFinite(data.success_rate)')
    expect(transparencySrc).toContain('Number.isFinite(Date.parse(data.updated_at))')
    expect(transparencySrc).toContain("typeof IntersectionObserver === 'function'")

    const scannerSrc = readFileSync(new URL('../src/pages/security-scanner.astro', import.meta.url), 'utf8')
    expect(scannerSrc).toContain("import { copyTextToClipboard } from '../../../shared/clipboard.client'")
    expect(scannerSrc).toContain('copyGeneration')
    expect(scannerSrc).toContain("document.readyState === 'loading'")

    const storiesSrc = readFileSync(new URL('../src/components/app-store-refusal-stories/AppleRejectionStoriesListing.astro', import.meta.url), 'utf8')
    expect(storiesSrc).toContain("document.readyState === 'loading'")
    expect(storiesSrc).toContain('validTags')
  })
})

describe('round 6 readme-banner and operational script guardrails', () => {
  test('handleReadmeBanner returns 200 SVG even when Cache API match or put throws', async () => {
    const failingCache = {
      match: async () => {
        throw new Error('cache read unavailable')
      },
      put: async () => {
        throw new Error('cache write unavailable')
      },
    }
    globalThis.caches = { default: failingCache } as unknown as CacheStorage

    const response = await handleReadmeBanner(new Request('https://capgo.app/readme-banner.svg?campaign=live-update'))
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8')
    expect(await response.text()).toContain('<svg')
  })

  test('sitemap and image validation scripts fail on empty inputs, attach timeouts, and fall back from HEAD 405/501 to GET', async () => {
    const emptySitemapFetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal)
      return new Response('<urlset></urlset>', { status: 200 })
    }) as unknown as typeof fetch

    await expect(collectSitemapUrls('https://capgo.app/sitemap-0.xml', new Set(), emptySitemapFetch)).rejects.toThrow('No URLs found')

    const prevExitCode = process.exitCode
    try {
      process.exitCode = 0
      await checkSitemapUrls('https://capgo.app/sitemap-0.xml', emptySitemapFetch)
      expect(process.exitCode).toBe(1)

      process.exitCode = 0
      await verifyHtmlElements('https://capgo.app/sitemap-0.xml', emptySitemapFetch)
      expect(process.exitCode).toBe(1)

      process.exitCode = 0
      await checkImagesInSrcFolder({ extractUrls: async () => [] })
      expect(process.exitCode).toBe(1)
    } finally {
      process.exitCode = prevExitCode ?? 0
    }

    const methods: string[] = []
    let canceledBodies = 0
    const imageFetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal)
      methods.push(init?.method ?? 'GET')
      const status = init?.method === 'HEAD' ? 405 : 200
      return {
        status,
        body: {
          cancel: async () => {
            canceledBodies += 1
          },
        },
      } as unknown as Response
    }) as unknown as typeof fetch

    const status = await checkImageUrl('https://capgo.app/example.png', imageFetch)
    expect(status).toBe(200)
    expect(methods).toEqual(['HEAD', 'GET'])
    expect(canceledBodies).toBe(2)
  })

  test('fetch-build-data rejects empty apps, invalid usage, and bandwidth-only credits', async () => {
    const bandwidthOnlyFetch = (async () => Response.json([{ type: 'bandwidth', price: 10 }])) as unknown as typeof fetch
    await expect(fetchCredits(bandwidthOnlyFetch)).rejects.toThrow('credits response is empty after filtering bandwidth')

    const validCreditsFetch = (async () => Response.json([{ type: 'bandwidth' }, { type: 'builds', price: 20 }])) as unknown as typeof fetch
    expect(await fetchCredits(validCreditsFetch)).toEqual([{ type: 'builds', price: 20 }])

    const badStorePayloads = [
      { apps: [], usage: 100 },
      { apps: [{ url: 'https://x', title: 'App' }], usage: null },
      { apps: [{ url: 'https://x', title: 'App' }], usage: '' },
      { apps: [{ url: 'https://x', title: 'App' }], usage: 0 },
      { apps: [{ url: 'https://x', title: 'App' }], usage: -5 },
    ]
    for (const payload of badStorePayloads) {
      const badFetch = (async () => Response.json(payload)) as unknown as typeof fetch
      await expect(fetchStoreTop(badFetch)).rejects.toThrow('unexpected shape')
    }
  })

  test('deep-link validator API rejects non-http schemes clearly, cancels redirect bodies, handles bad Location headers, and maps timeouts', async () => {
    const { handleToolApiRequest } = await import('../src/lib/tools/api')
    const makePost = (domain: string, ip: string) =>
      new Request('https://capgo.app/api/tools/deep-link-validator', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cf-connecting-ip': ip,
        },
        body: JSON.stringify({ domain }),
      })

    const ftpRes = await handleToolApiRequest(makePost('ftp://example.com', '198.51.100.1'), {})
    expect(ftpRes?.status).toBe(400)
    const ftpBody = (await ftpRes?.json()) as { error: string }
    expect(ftpBody.error).toContain('Only HTTPS domains')

    const jsRes = await handleToolApiRequest(makePost('javascript:alert(1)', '198.51.100.2'), {})
    expect(jsRes?.status).toBe(400)
    const jsBody = (await jsRes?.json()) as { error: string }
    expect(jsBody.error).toContain('Only HTTPS domains')

    const originalFetch = globalThis.fetch
    let canceledRedirectBodies = 0
    try {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('apple-app-site-association')) {
          return {
            status: 302,
            ok: false,
            headers: new Headers({ location: 'https://[invalid-host' }),
            body: {
              cancel: async () => {
                canceledRedirectBodies += 1
              },
            },
          } as unknown as Response
        }
        const abortErr = new Error('The user aborted a request.')
        abortErr.name = 'AbortError'
        throw abortErr
      }) as unknown as typeof fetch

      const probeRes = await handleToolApiRequest(makePost('example.com', '198.51.100.3'), {})
      expect(probeRes?.status).toBe(200)
      const data = (await probeRes?.json()) as {
        aasa: { ok: boolean; status: number; redirected: boolean; error?: string }
        assetLinks: { ok: boolean; status: number; error?: string }
      }
      expect(canceledRedirectBodies).toBeGreaterThanOrEqual(2)
      expect(data.aasa.ok).toBe(false)
      expect(data.aasa.status).toBe(302)
      expect(data.aasa.redirected).toBe(true)
      expect(data.aasa.error).toContain('invalid Location header')
      expect(data.assetLinks.ok).toBe(false)
      expect(data.assetLinks.error).toBe('Timed out after 8 seconds waiting for the remote server.')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test('copyTextWithButtonFeedback cancels overlapping timers and shows failure feedback instead of silently swallowing errors', async () => {
    const { copyTextWithButtonFeedback } = await import('../src/scripts/tool-client')
    const prevWindow = (globalThis as any).window
    const prevNavigator = (globalThis as any).navigator
    const prevDocument = (globalThis as any).document

    const timers = new Map<number, () => void>()
    let nextTimerId = 1
    const clearedTimers: number[] = []
    let clipboardShouldFail = false
    const copiedValues: string[] = []

    ;(globalThis as any).window = {
      setTimeout: (cb: () => void) => {
        const id = nextTimerId++
        timers.set(id, cb)
        return id
      },
      clearTimeout: (id: number) => {
        clearedTimers.push(id)
        timers.delete(id)
      },
    }
    ;(globalThis as any).navigator = {
      clipboard: {
        writeText: async (value: string) => {
          if (clipboardShouldFail) throw new Error('denied')
          copiedValues.push(value)
        },
      },
    }
    ;(globalThis as any).document = {
      activeElement: null,
      createElement: () => ({
        value: '',
        style: {},
        setAttribute() {},
        focus() {},
        select() {},
        remove() {},
      }),
      body: {
        appendChild() {},
      },
      execCommand: () => false,
    }

    try {
      const button = { textContent: 'Copy' } as unknown as HTMLButtonElement
      const ok1 = await copyTextWithButtonFeedback('first', button, {
        copiedLabel: 'Copied',
        defaultLabel: 'Copy',
        failedLabel: 'Copy failed',
      })
      expect(ok1).toBe(true)
      expect(button.textContent).toBe('Copied')
      expect(copiedValues).toEqual(['first'])

      const ok2 = await copyTextWithButtonFeedback('second', button, {
        copiedLabel: 'Copied',
        defaultLabel: 'Copy',
        failedLabel: 'Copy failed',
      })
      expect(ok2).toBe(true)
      expect(clearedTimers).toEqual([1])
      expect(timers.has(1)).toBe(false)
      expect(timers.has(2)).toBe(true)

      timers.get(2)?.()
      expect(button.textContent).toBe('Copy')

      clipboardShouldFail = true
      const ok3 = await copyTextWithButtonFeedback('third', button, {
        copiedLabel: 'Copied',
        defaultLabel: 'Copy',
        failedLabel: 'Copy failed',
      })
      expect(ok3).toBe(false)
      expect(button.textContent).toBe('Copy failed')
    } finally {
      ;(globalThis as any).window = prevWindow
      ;(globalThis as any).navigator = prevNavigator
      ;(globalThis as any).document = prevDocument
    }
  })
})
