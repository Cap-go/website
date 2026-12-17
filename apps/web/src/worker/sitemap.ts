import {
  expandEnglishSitemapUrls,
  parseSitemapUrlsetXml,
  renderSitemapUrlsetXml,
  type SitemapExpansionAbortSignal,
  type SitemapUrlMeta,
} from '../../../shared/sitemapI18n'
import {
  resolveSitemapDeployScope,
  sitemapEdgeCacheRequest,
  type SitemapDeployScope,
  type SitemapDeployScopeEnv,
} from '../../../shared/sitemapDeployScope'
import { readPersistedExpandedSitemap, writePersistedExpandedSitemap } from '../../../shared/sitemapPersistence'
import type { TranslationStoreReader } from '../../../shared/translationReadiness'
import { workerCache } from './cached-json'
import type { BackgroundContext } from './types'

const SITEMAP_CACHE_SECONDS = 21_600
const SITEMAP_EXPAND_CONCURRENCY = 48
const SITEMAP_INLINE_EXPAND_BUDGET_MS = 1800

type SitemapEnv = SitemapDeployScopeEnv & {
  ASSETS: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> }
  TRANSLATION_STORE?: TranslationStoreReader
}

function sitemapHeaders(cacheControl = `public, max-age=${SITEMAP_CACHE_SECONDS}`): Headers {
  return new Headers({
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': cacheControl,
  })
}

function sitemapResponse(body: string | null, method: string, headers: Headers): Response {
  if (method === 'HEAD') return new Response(null, { status: 200, headers })
  return new Response(body, { status: 200, headers })
}

async function loadEnglishSitemapFromAssets(request: Request, env: SitemapEnv): Promise<{ staticXml: string; origin: string; englishUrls: SitemapUrlMeta[] } | Response> {
  const assetUrl = new URL('/sitemap-0.xml', request.url)
  const headers = new Headers(request.headers)
  headers.delete('If-None-Match')
  headers.delete('If-Modified-Since')
  const asset = await env.ASSETS.fetch(new Request(assetUrl, { method: 'GET', headers }))
  if (!asset.ok) return asset
  const staticXml = await asset.text()
  return { staticXml, origin: assetUrl.origin, englishUrls: parseSitemapUrlsetXml(staticXml) }
}

async function buildExpandedSitemapXml(
  origin: string,
  englishUrls: readonly SitemapUrlMeta[],
  store: TranslationStoreReader,
  options?: { deadlineAt?: number; abort?: SitemapExpansionAbortSignal },
): Promise<string> {
  const expanded = await expandEnglishSitemapUrls(englishUrls, store, {
    concurrency: SITEMAP_EXPAND_CONCURRENCY,
    deadlineAt: options?.deadlineAt,
    abort: options?.abort,
  })
  return renderSitemapUrlsetXml(origin, expanded)
}

let sitemapEdgeCacheWriteChain: Promise<void> = Promise.resolve()

function chainSitemapEdgeCachePut(
  cache: Cache,
  cacheKey: Request,
  body: string,
  onlyIfAbsent: boolean,
): Promise<void> {
  const next = sitemapEdgeCacheWriteChain.then(async () => {
    if (onlyIfAbsent && (await cache.match(cacheKey))) return
    await cache.put(cacheKey, sitemapResponse(body, 'GET', sitemapHeaders()))
  })
  sitemapEdgeCacheWriteChain = next.catch(() => {})
  return next
}

async function revalidateExpandedSitemap(
  request: Request,
  env: SitemapEnv,
  scope: SitemapDeployScope,
  cache: Cache | undefined,
  cacheKey: Request,
): Promise<void> {
  const loaded = await loadEnglishSitemapFromAssets(request, env)
  if (loaded instanceof Response || !env.TRANSLATION_STORE) return
  const { origin, englishUrls } = loaded
  const abort: SitemapExpansionAbortSignal = { aborted: false }
  try {
    const body = await buildExpandedSitemapXml(origin, englishUrls, env.TRANSLATION_STORE, { abort })
    await writePersistedExpandedSitemap(env.TRANSLATION_STORE, scope, body)
    if (cache) {
      await chainSitemapEdgeCachePut(cache, cacheKey, body, false)
    }
  } catch (error) {
    console.error('sitemap revalidate: expansion or persist failed', error)
    throw error
  }
}

let sitemapRevalidateInFlight: Promise<void> | undefined

function scheduleRevalidation(
  request: Request,
  env: SitemapEnv,
  scope: SitemapDeployScope,
  ctx: BackgroundContext | undefined,
  cache: Cache | undefined,
  cacheKey: Request,
): void {
  if (!env.TRANSLATION_STORE) return
  if (sitemapRevalidateInFlight) return
  const task = revalidateExpandedSitemap(request, env, scope, cache, cacheKey).finally(() => {
    if (sitemapRevalidateInFlight === task) sitemapRevalidateInFlight = undefined
  })
  sitemapRevalidateInFlight = task
  const handled = task.catch(() => {})
  if (ctx) ctx.waitUntil(handled)
  else void handled
}

/** Visible to unit tests only. */
export function resetSitemapRevalidateCoalescingForTesting(): void {
  sitemapRevalidateInFlight = undefined
  sitemapEdgeCacheWriteChain = Promise.resolve()
}

/** Visible to unit tests only. */
export function testSitemapDeployScope(request: Request, env: SitemapEnv): SitemapDeployScope {
  return resolveSitemapDeployScope(request, env)
}

export async function handleWebSitemap0(request: Request, env: SitemapEnv, ctx?: BackgroundContext): Promise<Response | null> {
  const pathname = new URL(request.url).pathname
  if (pathname !== '/sitemap-0.xml') return null

  const scope = resolveSitemapDeployScope(request, env)
  const cache = workerCache()
  const cacheKey = sitemapEdgeCacheRequest(scope)
  const cached = cache ? await cache.match(cacheKey) : undefined
  if (cached) {
    if (request.method === 'HEAD') return new Response(null, { status: cached.status, headers: cached.headers })
    return cached
  }

  const headers = sitemapHeaders()

  if (env.TRANSLATION_STORE) {
    let persisted: string | null = null
    try {
      persisted = await readPersistedExpandedSitemap(env.TRANSLATION_STORE, scope)
    } catch {
      persisted = null
    }
    if (persisted) {
      scheduleRevalidation(request, env, scope, ctx, cache, cacheKey)
      if (cache && ctx) {
        ctx.waitUntil(chainSitemapEdgeCachePut(cache, cacheKey, persisted, true).catch(() => {}))
      }
      return sitemapResponse(persisted, request.method, headers)
    }
  }

  const loaded = await loadEnglishSitemapFromAssets(request, env)
  if (loaded instanceof Response) return loaded
  const { staticXml, origin, englishUrls } = loaded

  if (!env.TRANSLATION_STORE) return sitemapResponse(staticXml, request.method, headers)

  if (ctx) {
    scheduleRevalidation(request, env, scope, ctx, cache, cacheKey)
    return sitemapResponse(staticXml, request.method, headers)
  }

  const deadlineAt = Date.now() + SITEMAP_INLINE_EXPAND_BUDGET_MS
  const expanded = await Promise.race([
    buildExpandedSitemapXml(origin, englishUrls, env.TRANSLATION_STORE, { deadlineAt }).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SITEMAP_INLINE_EXPAND_BUDGET_MS)),
  ])
  if (!expanded) return sitemapResponse(staticXml, request.method, headers)

  return sitemapResponse(expanded, request.method, headers)
}