// Submit recently modified sitemap URLs to IndexNow (Bing, Yandex, Seznam, Naver, Yep...).
// Usage: bun run scripts/indexnow.ts [days|all]   (default: 2 days)
// The key is public by design: IndexNow verifies it against https://capgo.app/<key>.txt.

const HOST = 'capgo.app'
const KEY = 'ue6dw2uu67eum6y2m8en775jjf1qhe1r'
const SITEMAP_INDEX = `https://${HOST}/sitemap-index.xml`
const ENDPOINT = 'https://api.indexnow.org/indexnow'
const BATCH_SIZE = 10_000
const FETCH_TIMEOUT_MS = 30_000

type SitemapUrl = { loc: string; lastmod?: Date }

function matchAll(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1].trim())
}

export function parseSinceTimestamp(arg: string, nowMs = Date.now()): number | undefined {
  const trimmed = arg.trim()
  if (trimmed === 'all') return undefined
  if (!trimmed) throw new Error(`Invalid days argument: ${arg}`)
  const days = Number(trimmed)
  if (!Number.isFinite(days) || days <= 0) throw new Error(`Invalid days argument: ${arg}`)
  return nowMs - days * 24 * 60 * 60 * 1000
}

async function fetchText(url: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`)
  return res.text()
}

export async function collectUrls(
  sitemapUrl: string,
  seen = new Set<string>(),
  fetchImpl: typeof fetch = fetch,
  failures: string[] = [],
): Promise<{ urls: SitemapUrl[]; failures: string[] }> {
  if (seen.has(sitemapUrl)) return { urls: [], failures }
  seen.add(sitemapUrl)
  const xml = await fetchText(sitemapUrl, fetchImpl)
  if (xml.includes('<sitemapindex')) {
    const children = matchAll(xml, 'sitemap')
      .map((block) => matchAll(block, 'loc')[0])
      .filter(Boolean)
    const results = await Promise.allSettled(children.map((child) => collectUrls(child, seen, fetchImpl, failures)))
    for (const [index, r] of results.entries()) {
      if (r.status === 'rejected') {
        const message = `${children[index]}: ${r.reason}`
        failures.push(message)
        console.warn(`Skipping sitemap: ${message}`)
      }
    }
    return {
      urls: results.flatMap((r) => (r.status === 'fulfilled' ? r.value.urls : [])),
      failures,
    }
  }
  const urls = matchAll(xml, 'url').map((block) => {
    const lastmod = matchAll(block, 'lastmod')[0]
    return { loc: matchAll(block, 'loc')[0], lastmod: lastmod ? new Date(lastmod) : undefined }
  })
  return { urls, failures }
}

async function submit(urlList: string[], fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (res.status !== 200 && res.status !== 202) throw new Error(`IndexNow rejected batch: ${res.status} ${await res.text()}`)
  console.log(`Submitted ${urlList.length} URLs (${res.status})`)
}

if (import.meta.main) {
  const arg = process.argv[2] ?? '2'
  const since = parseSinceTimestamp(arg)

  const { urls: all, failures } = await collectUrls(SITEMAP_INDEX)
  if (all.length === 0) {
    const failureNote = failures.length ? ` (${failures.length} child sitemap failures)` : ''
    throw new Error(`No sitemap URLs collected from ${SITEMAP_INDEX}${failureNote}`)
  }
  const urls = [
    ...new Set(all.filter((u) => u.loc?.startsWith(`https://${HOST}/`) && (since === undefined || (u.lastmod !== undefined && u.lastmod.getTime() >= since))).map((u) => u.loc)),
  ]
  console.log(`Found ${all.length} sitemap URLs, ${urls.length} to submit`)

  for (let i = 0; i < urls.length; i += BATCH_SIZE) await submit(urls.slice(i, i + BATCH_SIZE))
  if (failures.length > 0) {
    throw new Error(`IndexNow run finished with ${failures.length} failed child sitemap(s): ${failures.join('; ')}`)
  }
}
