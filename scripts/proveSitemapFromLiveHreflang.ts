/**
 * Prod-scale sitemap proof without R2 creds: scrape hreflang alternates from live capgo.app HTML
 * (same source as withTranslationReadiness) and run expandEnglishSitemapUrls.
 */
import {
  deduplicateEnglishCanonicalSitemapUrls,
  expandEnglishSitemapUrls,
  parseSitemapUrlsetXml,
  renderSitemapUrlsetXml,
} from '../apps/shared/sitemapI18n'
import { readyLocalesFromHtmlHreflang } from '../apps/shared/sitemapHreflangHtml'
import { TRANSLATED_LOCALES, translationReadinessManifestKey, type TranslationStoreReader } from '../apps/shared/translationReadiness'

const ORIGIN = 'https://capgo.app/'
const SITEMAP_URL = 'https://capgo.app/sitemap-0.xml'
const FETCH_CONCURRENCY = 40
const SAMPLE_LOCALE_CHECKS = 20

function logSafeText(value: string): string {
  return value.replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ')
}

function writeStdout(line: string): void {
  process.stdout.write(`${line}\n`)
}

function writeStdoutJson(value: unknown): void {
  writeStdout(
    JSON.stringify(value, (_key, entry) => {
      if (typeof entry === 'string') return logSafeText(entry)
      return entry
    }),
  )
}

function linkAttribute(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')
  const match = tag.match(re)
  return match ? (match[1] ?? match[2]) : undefined
}

async function mapWithConcurrency<T, R>(items: readonly T[], concurrency: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let index = 0
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (index < items.length) {
        const current = index++
        results[current] = await mapper(items[current])
      }
    }),
  )
  return results
}

function hreflangStore(manifestByPath: Record<string, string[]>): TranslationStoreReader {
  return {
    async get(key: string) {
      for (const [pathname, locales] of Object.entries(manifestByPath)) {
        const url = new URL(pathname, ORIGIN)
        const manifestKey = await translationReadinessManifestKey(url)
        if (manifestKey === key) {
          return { text: async () => JSON.stringify({ locales, updatedAt: Date.now() }) }
        }
      }
      return null
    },
  }
}

function countLocaleLocs(locs: string[]): Record<string, number> {
  const counts = Object.fromEntries(TRANSLATED_LOCALES.map((locale) => [locale, 0])) as Record<string, number>
  for (const loc of locs) {
    const first = new URL(loc).pathname.split('/').filter(Boolean)[0]
    if (first && first in counts) counts[first] += 1
  }
  return counts
}

function extractOneUrlEntry(xml: string, needle: string): string | null {
  const idx = xml.indexOf(needle)
  if (idx < 0) return null
  const start = xml.lastIndexOf('<url>', idx)
  const end = xml.indexOf('</url>', idx)
  if (start < 0 || end < 0) return null
  return xml.slice(start, end + 6)
}

function canonicalMatches(html: string, expected: string): boolean {
  const tags = html.match(/<link\b[^>]*>/gi) ?? []
  const canonical = tags.find((tag) => linkAttribute(tag, 'rel')?.toLowerCase() === 'canonical')
  if (!canonical) return false
  const href = linkAttribute(canonical, 'href')
  if (!href) return false
  try {
    return new URL(href).href === new URL(expected).href
  } catch {
    return false
  }
}

function hasNoindex(html: string): boolean {
  if (/<meta[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) return true
  return false
}

function pickRandom<T>(items: T[], count: number): T[] {
  const copy = [...items]
  const picked: T[] = []
  while (picked.length < count && copy.length > 0) {
    const i = Math.floor(Math.random() * copy.length)
    picked.push(copy.splice(i, 1)[0])
  }
  return picked
}

async function main(): Promise<void> {
  writeStdout('Method: live HTML hreflang scrape on capgo.app (not prod R2 bucket)')
  const sitemapXml = await fetch(SITEMAP_URL).then((r) => r.text())
  const englishUrls = deduplicateEnglishCanonicalSitemapUrls(parseSitemapUrlsetXml(sitemapXml))
  const englishUrlCount = englishUrls.length
  writeStdoutJson({ english_urls_in_sitemap: englishUrlCount })

  const manifestByPath: Record<string, string[]> = {}
  const scrapeErrors: string[] = []

  await mapWithConcurrency(englishUrls, FETCH_CONCURRENCY, async (item) => {
    const url = item.loc
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'CapgoSitemapProof/1.0' } })
      if (!res.ok) {
        scrapeErrors.push(`${url} -> HTTP ${res.status}`)
        manifestByPath[new URL(url).pathname] = ['en']
        return
      }
      const html = await res.text()
      manifestByPath[new URL(url).pathname] = readyLocalesFromHtmlHreflang(html)
    } catch (error) {
      scrapeErrors.push(`${url} -> ${error instanceof Error ? error.message : String(error)}`)
      manifestByPath[new URL(url).pathname] = ['en']
    }
  })

  if (scrapeErrors.length > 0) {
    writeStdoutJson({ scrape_warnings: scrapeErrors.length, note: 'defaulting those URLs to en-only' })
  }

  const store = hreflangStore(manifestByPath)
  const expanded = await expandEnglishSitemapUrls(englishUrls, store, { concurrency: 48 })
  const rendered = await renderSitemapUrlsetXml('https://capgo.app', expanded)
  const locs = [...rendered.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  const hreflangCount = (rendered.match(/hreflang=/g) ?? []).length
  const localeCounts = countLocaleLocs(locs)

  const fullLocalePages = Object.entries(manifestByPath).filter(([, locales]) => locales.length >= TRANSLATED_LOCALES.length)
  const partialPage = Object.entries(manifestByPath).find(([, locales]) => locales.length > 1 && locales.length < TRANSLATED_LOCALES.length + 1)
  const englishOnlyPage = Object.entries(manifestByPath).find(([, locales]) => locales.length === 1 && locales[0] === 'en')

  const uncompressedBytes = Buffer.byteLength(rendered, 'utf8')
  const googleMaxBytes = 52_428_800
  const googleMaxUrls = 50_000
  writeStdoutJson({
    total_locs: locs.length,
    hreflang_attributes: hreflangCount,
    per_locale_locs: localeCounts,
    uncompressed_bytes_utf8: uncompressedBytes,
    uncompressed_mib: Number((uncompressedBytes / 1024 / 1024).toFixed(2)),
    within_google_url_limit: locs.length < googleMaxUrls,
    within_google_size_limit: uncompressedBytes < googleMaxBytes,
  })

  const fullExamplePath = fullLocalePages[0]?.[0] ?? '/pricing/'
  const partialExamplePath = partialPage?.[0] ?? englishOnlyPage?.[0] ?? '/'
  writeStdout('--- full locale cluster example ---')
  writeStdout(
    logSafeText(
      extractOneUrlEntry(rendered, `https://capgo.app/fr${fullExamplePath === '/' ? '' : fullExamplePath}`) ??
        extractOneUrlEntry(rendered, `https://capgo.app${fullExamplePath}`) ??
        '',
    ),
  )
  writeStdout('--- partial or english-only example ---')
  writeStdout(logSafeText(extractOneUrlEntry(rendered, `https://capgo.app${partialExamplePath}`) ?? ''))

  if (englishOnlyPage) {
    const path = logSafeText(englishOnlyPage[0])
    const excluded = locs.some((loc) => loc.includes(`/fr${path === '/' ? '' : path}`))
    writeStdoutJson({ english_only_page: path, locale_locs_in_expansion: excluded, expected_locale_locs: false })
  }

  const localeLocs = locs.filter((loc) => /\/(de|es|fr|id|it|ja|ko|zh)\//.test(loc))
  const sample = pickRandom(localeLocs, SAMPLE_LOCALE_CHECKS)
  writeStdoutJson({ random_locale_url_check_count: sample.length })
  const checkResults: { url: string; status: number; canonical: boolean; noindex: boolean }[] = []
  for (const url of sample) {
    const res = await fetch(url)
    const html = await res.text()
    checkResults.push({
      url,
      status: res.status,
      canonical: canonicalMatches(html, url),
      noindex: hasNoindex(html),
    })
  }
  writeStdoutJson({ locale_url_checks: checkResults })
  const failed = checkResults.filter((r) => r.status !== 200 || !r.canonical || r.noindex)
  if (failed.length > 0) {
    writeStdoutJson({ failed_checks: failed.length })
    process.exit(1)
  }
}

await main()