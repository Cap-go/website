import fg from 'fast-glob'
import fs from 'node:fs/promises'
import * as linkifyIt from 'linkify-it'

const LinkifyCtor = linkifyIt.default ?? linkifyIt
const linkify = new LinkifyCtor()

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

async function checkImagesInSrcFolder() {
  try {
    const imageUrls = await extractImageUrlsFromDir()
    const batchSize = 50
    const brokenUrls = []
    console.log('Total unique image links to check:', imageUrls.length)
    for (let i = 0; i < imageUrls.length; i += batchSize) {
      const batch = imageUrls.slice(i, i + batchSize)
      const batchPromises = batch.map(async (url) => {
        try {
          const res = await fetch(url, { method: 'HEAD' })
          if (res.status >= 400) {
            brokenUrls.push({ url, status: res.status })
            console.log(`${res.status}: ${url}`)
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
  } catch (error) {
    console.error('Error processing images:', error)
    process.exitCode = 1
  }
}

checkImagesInSrcFolder()
