import { XMLParser } from 'fast-xml-parser'

const parser = new XMLParser()
export const SITEMAP_FETCH_TIMEOUT_MS = 15_000
const ALLOWED_ORIGIN_BY_HOST = new Map([
  ['capgo.app', 'https://capgo.app'],
  ['development.capgo.app', 'https://development.capgo.app'],
])
export const DEFAULT_SITEMAP_INDEX_URL = 'https://capgo.app/sitemap-index.xml'
const CLI_SITEMAP_TARGETS = new Map([
  ['', DEFAULT_SITEMAP_INDEX_URL],
  ['prod', DEFAULT_SITEMAP_INDEX_URL],
  [DEFAULT_SITEMAP_INDEX_URL, DEFAULT_SITEMAP_INDEX_URL],
  ['dev', 'https://development.capgo.app/sitemap-index.xml'],
  ['https://development.capgo.app/sitemap-index.xml', 'https://development.capgo.app/sitemap-index.xml'],
])

export function resolveCliSitemapTarget(rawArg) {
  const key = (rawArg ?? '').trim()
  const target = CLI_SITEMAP_TARGETS.get(key)
  if (!target) {
    throw new Error(`Unsupported sitemap target "${key}". Use "prod", "dev", or a Capgo sitemap-index.xml URL.`)
  }
  return target
}

export function resolveAllowedSitemapUrl(input) {
  const parsed = new URL(input)
  const origin = parsed.protocol === 'https:' ? ALLOWED_ORIGIN_BY_HOST.get(parsed.hostname.toLowerCase()) : undefined
  if (!origin) {
    throw new Error(`Refusing to fetch disallowed sitemap URL: ${input}`)
  }
  return `${origin}${parsed.pathname}`
}

export async function collectSitemapUrls(sitemapUrl, seen = new Set(), fetcher = fetch) {
  const isRoot = seen.size === 0
  const safeUrl = resolveAllowedSitemapUrl(sitemapUrl)
  if (seen.has(safeUrl)) return []
  seen.add(safeUrl)

  const response = await fetcher(safeUrl, { signal: AbortSignal.timeout(SITEMAP_FETCH_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Failed to fetch sitemap ${safeUrl}: ${response.status} ${response.statusText}`)
  const xmlData = await response.text()
  const jsonObj = parser.parse(xmlData)

  let urls = []
  const childSitemaps = jsonObj?.sitemapindex?.sitemap
  if (childSitemaps) {
    const list = Array.isArray(childSitemaps) ? childSitemaps : [childSitemaps]
    const nested = await Promise.all(list.filter((entry) => typeof entry?.loc === 'string').map((entry) => collectSitemapUrls(entry.loc, seen, fetcher)))
    urls = nested.flat()
  } else {
    const rawUrls = jsonObj?.urlset?.url
    if (rawUrls) {
      const list = Array.isArray(rawUrls) ? rawUrls : [rawUrls]
      urls = list.map((u) => u?.loc).filter((loc) => typeof loc === 'string' && loc.startsWith('https://'))
    }
  }

  if (isRoot && urls.length === 0) {
    throw new Error(`No URLs found in sitemap ${safeUrl}`)
  }
  return urls
}
