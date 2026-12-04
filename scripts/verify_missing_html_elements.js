import { load } from 'cheerio'
import { XMLParser } from 'fast-xml-parser'

const parser = new XMLParser()

async function collectSitemapUrls(sitemapUrl, seen = new Set()) {
  if (seen.has(sitemapUrl)) return []
  seen.add(sitemapUrl)
  const response = await fetch(sitemapUrl)
  if (!response.ok) throw new Error(`Failed to fetch sitemap ${sitemapUrl}: ${response.status} ${response.statusText}`)
  const xmlData = await response.text()
  const jsonObj = parser.parse(xmlData)

  const childSitemaps = jsonObj?.sitemapindex?.sitemap
  if (childSitemaps) {
    const list = Array.isArray(childSitemaps) ? childSitemaps : [childSitemaps]
    const nested = await Promise.all(list.map((entry) => collectSitemapUrls(entry.loc, seen)))
    return nested.flat()
  }

  const rawUrls = jsonObj?.urlset?.url
  if (!rawUrls) return []
  const list = Array.isArray(rawUrls) ? rawUrls : [rawUrls]
  return list.map((u) => u.loc).filter(Boolean)
}

async function verifyHtmlElements(sitemapUrl) {
  try {
    const urls = [...new Set(await collectSitemapUrls(sitemapUrl))]
    console.log(`Total URLs found: ${urls.length}`)
    const batchSize = 100
    const missingHreflangs = []
    const canonicalIssues = []
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize)
      const batchPromises = batch.map(async (url) => {
        try {
          const res = await fetch(url)
          if (!res.ok) {
            console.log(`Error found: ${url} with status ${res.status}`)
            canonicalIssues.push({ url, reason: `HTTP ${res.status}` })
            return
          }
          const html = await res.text()
          const $ = load(html)
          const canonical = $('link[rel="canonical"]').attr('href')
          const hreflangs = $('link[rel="alternate"][hreflang]')
            .map((_, el) => $(el).attr('hreflang'))
            .get()
          if (!canonical) canonicalIssues.push({ url, reason: 'missing canonical' })
          else if (canonical !== url) canonicalIssues.push({ url, reason: `canonical mismatch: ${canonical}` })
          if (!hreflangs.includes('en') || !hreflangs.includes('x-default')) missingHreflangs.push(url)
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
  } catch (error) {
    console.error('Error processing sitemap:', error)
    process.exitCode = 1
  }
}

verifyHtmlElements(process.argv[2] || 'https://capgo.app/sitemap-index.xml')
