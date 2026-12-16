import { XMLParser } from 'fast-xml-parser'
import { SitemapStream, streamToPromise } from 'sitemap'
import { expandEnglishSitemapUrls, type SitemapUrlMeta } from '../../../shared/sitemapI18n'
import type { TranslationStoreReader } from '../../../shared/translationReadiness'

const SITEMAP_CACHE_PATH = 'https://capgo.app/__capgo-sitemap/v1/sitemap-0.xml'
const SITEMAP_CACHE_SECONDS = 21_600

function parseSitemapUrls(xml: string): SitemapUrlMeta[] {
  const jsonObj = new XMLParser().parse(xml) as { urlset?: { url?: SitemapUrlMeta | SitemapUrlMeta[] } }
  const rawUrls = jsonObj?.urlset?.url
  if (!rawUrls) return []
  return Array.isArray(rawUrls) ? rawUrls : [rawUrls]
}

export async function handleWebSitemap0(request: Request, env: { ASSETS: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> }; TRANSLATION_STORE?: TranslationStoreReader }): Promise<Response | null> {
  const pathname = new URL(request.url).pathname
  if (pathname !== '/sitemap-0.xml') return null

  const cache = typeof caches === 'undefined' ? undefined : caches.default
  const cacheKey = new Request(SITEMAP_CACHE_PATH, { method: 'GET' })
  if (cache && request.method === 'GET') {
    const cached = await cache.match(cacheKey)
    if (cached) return cached
  }

  const asset = await env.ASSETS.fetch(new Request(new URL('/sitemap-0.xml', request.url), request))
  if (!asset.ok) return asset

  const englishUrls = parseSitemapUrls(await asset.text())
  const expanded = await expandEnglishSitemapUrls(englishUrls, env.TRANSLATION_STORE)
  const smStream = new SitemapStream({ hostname: new URL(request.url).origin })
  for (const item of expanded) {
    smStream.write({
      url: item.loc,
      lastmod: item.lastmod,
      changefreq: item.changefreq,
      priority: item.priority,
      links: item.links,
    })
  }
  smStream.end()
  const body = (await streamToPromise(smStream)).toString()

  const headers = new Headers({
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': `public, max-age=${SITEMAP_CACHE_SECONDS}`,
  })
  const response = new Response(request.method === 'HEAD' ? null : body, { status: 200, headers })
  if (cache && request.method === 'GET') await cache.put(cacheKey, response.clone())
  return response
}