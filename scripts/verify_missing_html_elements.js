import { load } from 'cheerio'
import { SITEMAP_FETCH_TIMEOUT_MS, collectSitemapUrls, resolveAllowedSitemapUrl, resolveCliSitemapTarget } from './lib/sitemapUrls.js'

export async function verifyHtmlElements(sitemapUrl, fetcher = fetch) {
  try {
    const urls = [...new Set(await collectSitemapUrls(sitemapUrl, new Set(), fetcher))]
    if (urls.length === 0) {
      throw new Error(`No URLs found in sitemap ${sitemapUrl}`)
    }
    console.log(`Total URLs found: ${urls.length}`)
    const batchSize = 100
    const missingHreflangs = []
    const canonicalIssues = []
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize)
      const batchPromises = batch.map(async (url) => {
        try {
          const safeUrl = resolveAllowedSitemapUrl(url)
          const res = await fetcher(safeUrl, { signal: AbortSignal.timeout(SITEMAP_FETCH_TIMEOUT_MS) })
          if (!res.ok) {
            console.log(`Error found: ${safeUrl} with status ${res.status}`)
            canonicalIssues.push({ url: safeUrl, reason: `HTTP ${res.status}` })
            return
          }
          const html = await res.text()
          const $ = load(html)
          const canonical = $('link[rel="canonical"]').attr('href')
          const hreflangs = $('link[rel="alternate"][hreflang]')
            .map((_, el) => $(el).attr('hreflang'))
            .get()
          if (!canonical) canonicalIssues.push({ url: safeUrl, reason: 'missing canonical' })
          else if (canonical !== safeUrl) canonicalIssues.push({ url: safeUrl, reason: `canonical mismatch: ${canonical}` })
          if (!hreflangs.includes('en') || !hreflangs.includes('x-default')) missingHreflangs.push(safeUrl)
        } catch (err) {
          console.error(`Error checking ${url}: ${err.message}`)
          canonicalIssues.push({ url, reason: err.message })
        }
      })
      await Promise.all(batchPromises)
      console.log(`Processed ${Math.min(i + batchSize, urls.length)}/${urls.length} URLs`)
    }
    console.log(`\nSummary:`)
    console.log(`Canonical Issues (${canonicalIssues.length}):`)
    console.log(JSON.stringify(canonicalIssues, null, 2))
    console.log(`Missing Hreflang Links (${missingHreflangs.length}):`)
    console.log(JSON.stringify(missingHreflangs, null, 2))
    if (canonicalIssues.length > 0 || missingHreflangs.length > 0) {
      process.exitCode = 1
    }
    return { canonicalIssues, missingHreflangs }
  } catch (error) {
    console.error('Error processing sitemap:', error)
    process.exitCode = 1
    return { canonicalIssues: [], missingHreflangs: [], error }
  }
}

if (import.meta.main) {
  await verifyHtmlElements(resolveCliSitemapTarget(process.argv[2]))
}
