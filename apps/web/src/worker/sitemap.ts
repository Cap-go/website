import { expandEnglishSitemapUrls, parseSitemapUrlsetXml, renderSitemapUrlsetXml } from '../../../shared/sitemapI18n'
import type { TranslationStoreReader } from '../../../shared/translationReadiness'
import { workerCache } from './cached-json'

const SITEMAP_CACHE_PATH = 'https://capgo.app/__capgo-sitemap/v1/sitemap-0.xml'
const SITEMAP_CACHE_SECONDS = 21_600

export async function handleWebSitemap0(request: Request, env: { ASSETS: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> }; TRANSLATION_STORE?: TranslationStoreReader }): Promise<Response | null> {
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

  const origin = assetUrl.origin
  const englishUrls = parseSitemapUrlsetXml(await asset.text())
  const expanded = await expandEnglishSitemapUrls(englishUrls, env.TRANSLATION_STORE)
  const body = await renderSitemapUrlsetXml(origin, expanded)

  const headers = new Headers({
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': `public, max-age=${SITEMAP_CACHE_SECONDS}`,
  })
  const response = new Response(body, { status: 200, headers })
  if (cache) await cache.put(cacheKey, response.clone())
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
  return response
}