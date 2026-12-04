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

async function checkSitemapUrls(sitemapUrl) {
  try {
    const urls = [...new Set(await collectSitemapUrls(sitemapUrl))]
    console.log(`Total URLs found: ${urls.length}`)
    const failures = []
    const batchSize = 100
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize)
      const batchPromises = batch.map(async (url) => {
        try {
          const res = await fetch(url, { method: 'HEAD', redirect: 'manual' })
          if (res.status !== 200) {
            failures.push({ url, status: res.status, location: res.headers.get('location') ?? undefined })
            console.log(`Non-200 (${res.status}) found: ${url}`)
          }
        } catch (err) {
          failures.push({ url, status: 'Error', error: err.message })
          console.error(`Error checking ${url}: ${err.message}`)
        }
      })
      await Promise.all(batchPromises)
      console.log(`Processed ${Math.min(i + batchSize, urls.length)}/${urls.length} URLs`)
    }
    console.log(`\nSummary: ${failures.length} non-200 URL(s)`)
    failures.forEach((r) => console.log(`${r.status} ${r.url}${r.location ? ` -> ${r.location}` : ''}`))
    if (failures.length > 0) process.exitCode = 1
    return failures
  } catch (error) {
    console.error('Error processing sitemap:', error)
    process.exitCode = 1
    return []
  }
}

checkSitemapUrls(process.argv[2] || 'https://capgo.app/sitemap-index.xml')
