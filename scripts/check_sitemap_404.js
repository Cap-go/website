import { SITEMAP_FETCH_TIMEOUT_MS, collectSitemapUrls, resolveAllowedSitemapUrl, resolveCliSitemapTarget } from './lib/sitemapUrls.js'

export async function checkSitemapUrls(sitemapUrl, fetcher = fetch) {
  try {
    const urls = [...new Set(await collectSitemapUrls(sitemapUrl, new Set(), fetcher))]
    if (urls.length === 0) {
      throw new Error(`No URLs found in sitemap ${sitemapUrl}`)
    }
    console.log(`Total URLs found: ${urls.length}`)
    const failures = []
    const batchSize = 100
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize)
      const batchPromises = batch.map(async (url) => {
        try {
          const safeUrl = resolveAllowedSitemapUrl(url)
          const res = await fetcher(safeUrl, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(SITEMAP_FETCH_TIMEOUT_MS) })
          if (res.status !== 200) {
            failures.push({ url: safeUrl, status: res.status, location: res.headers.get('location') ?? undefined })
            console.log(`Non-200 (${res.status}) found: ${safeUrl}`)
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
    for (const r of failures) {
      const redirectInfo = r.location ? ` -> ${r.location}` : ''
      console.log(`${r.status} ${r.url}${redirectInfo}`)
    }
    if (failures.length > 0) process.exitCode = 1
    return failures
  } catch (error) {
    console.error('Error processing sitemap:', error)
    process.exitCode = 1
    return []
  }
}

if (import.meta.main) {
  await checkSitemapUrls(resolveCliSitemapTarget(process.argv[2]))
}
