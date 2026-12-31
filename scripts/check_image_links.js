import fg from 'fast-glob'
import { LinkifyIt } from 'linkify-it'
import fs from 'node:fs/promises'

const linkify = new LinkifyIt()
export const IMAGE_CHECK_TIMEOUT_MS = 15_000

async function extractImageUrlsFromDir() {
  const allUrls = new Set()
  const filePaths = await fg(['./apps/web/src/**/*', './apps/docs/src/**/*'], {
    dot: true,
    onlyFiles: true,
    ignore: ['**/node_modules/**', '**/.git/**'],
  })
  const imageExtensions = ['.webp', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.avif']
  for (const filePath of filePaths) {
    try {
      const content = await fs.readFile(filePath, 'utf8')
      const links = linkify.match(content) || []
      for (const { url } of links) {
        try {
          const tmp = new URL(url)
          if (imageExtensions.some((ext) => tmp.pathname.toLowerCase().endsWith(ext))) allUrls.add(url)
        } catch {
          // Skip invalid URLs found in code snippets.
        }
      }
    } catch {
      continue
    }
  }
  return [...allUrls]
}

export async function checkImageUrl(url, fetcher = fetch) {
  let res = await fetcher(url, { method: 'HEAD', signal: AbortSignal.timeout(IMAGE_CHECK_TIMEOUT_MS) })
  if (res.status === 405 || res.status === 501) {
    await res.body?.cancel?.().catch(() => {})
    res = await fetcher(url, { method: 'GET', signal: AbortSignal.timeout(IMAGE_CHECK_TIMEOUT_MS) })
  }
  await res.body?.cancel?.().catch(() => {})
  return res.status
}

export async function checkImagesInSrcFolder({ extractUrls = extractImageUrlsFromDir, fetcher = fetch } = {}) {
  try {
    const imageUrls = await extractUrls()
    if (imageUrls.length === 0) {
      throw new Error('No image URLs found to check')
    }
    const batchSize = 50
    const brokenUrls = []
    console.log('Total unique image links to check:', imageUrls.length)
    for (let i = 0; i < imageUrls.length; i += batchSize) {
      const batch = imageUrls.slice(i, i + batchSize)
      const batchPromises = batch.map(async (url) => {
        try {
          const status = await checkImageUrl(url, fetcher)
          if (status >= 400) {
            brokenUrls.push({ url, status })
            console.log(`${status}: ${url}`)
          }
        } catch {
          brokenUrls.push({ url, status: 'network_error' })
          console.log(`ERR: ${url}`)
        }
      })
      await Promise.all(batchPromises)
    }
    if (brokenUrls.length > 0) {
      console.error(`Found ${brokenUrls.length} broken image URL(s).`)
      process.exitCode = 1
    }
    return brokenUrls
  } catch (error) {
    console.error('Error processing images:', error)
    process.exitCode = 1
    return []
  }
}

if (import.meta.main) {
  await checkImagesInSrcFolder()
}
