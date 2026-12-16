import { expandEnglishSitemapUrls, parseSitemapUrlsetXml, renderSitemapUrlsetXml, type SitemapUrlMeta } from '../../../shared/sitemapI18n'
import type { TranslationStoreReader } from '../../../shared/translationReadiness'
import { workerCache } from './cached-json'
import type { BackgroundContext } from './types'

const SITEMAP_CACHE_PATH = 'https://capgo.app/__capgo-sitemap/v1/sitemap-0.xml'
const SITEMAP_CACHE_SECONDS = 21_600
const SITEMAP_EXPAND_BUDGET_MS = 1800
const SITEMAP_EXPAND_CONCURRENCY = 48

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

async function warmExpandedSitemapCache(
  cache: Cache,
  cacheKey: Request,
  origin: string,
  englishUrls: readonly SitemapUrlMeta[],
  store: TranslationStoreReader,
): Promise<void> {
  const expanded = await expandEnglishSitemapUrls(englishUrls, store, { concurrency: SITEMAP_EXPAND_CONCURRENCY })
  const body = await renderSitemapUrlsetXml(origin, expanded)
  await cache.put(cacheKey, sitemapResponse(body, 'GET', sitemapHeaders()))
}

export async function handleWebSitemap0(
  request: Request,
  env: { ASSETS: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> }; TRANSLATION_STORE?: TranslationStoreReader },
  ctx?: BackgroundContext,
): Promise<Response | null> {
  const pathname = new URL(request.url).pathname
  if (pathname !== '/sitemap-0.xml') return null

  const cache = workerCache()
  const cacheKey = new Request(SITEMAP_CACHE_PATH, { method: 'GET' })
  const cached = cache ? await cache.match(cacheKey) : undefined
  if (cached) {
    if (request.method === 'HEAD') return new Response(null, { status: cached.status, headers: cached.headers })
    return cached
  }

  const assetUrl = new URL('/sitemap-0.xml', request.url)
  const asset = await env.ASSETS.fetch(new Request(assetUrl, { method: 'GET', headers: request.headers }))
  if (!asset.ok) return asset

  const staticXml = await asset.text()
  const origin = assetUrl.origin
  const englishUrls = parseSitemapUrlsetXml(staticXml)
  const headers = sitemapHeaders()

  if (!env.TRANSLATION_STORE) return sitemapResponse(staticXml, request.method, headers)

  const deadlineAt = Date.now() + SITEMAP_EXPAND_BUDGET_MS
  const expanded = await Promise.race([
    expandEnglishSitemapUrls(englishUrls, env.TRANSLATION_STORE, { concurrency: SITEMAP_EXPAND_CONCURRENCY, deadlineAt }),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SITEMAP_EXPAND_BUDGET_MS)),
  ])

  if (!expanded) {
    if (cache && ctx) ctx.waitUntil(warmExpandedSitemapCache(cache, cacheKey, origin, englishUrls, env.TRANSLATION_STORE).catch(() => {}))
    return sitemapResponse(staticXml, request.method, headers)
  }

  const body = await renderSitemapUrlsetXml(origin, expanded)
  const response = sitemapResponse(body, request.method, headers)
  if (cache && request.method === 'GET' && ctx) {
    ctx.waitUntil(cache.put(cacheKey, sitemapResponse(body, 'GET', sitemapHeaders())).catch(() => {}))
  }
  return response
}