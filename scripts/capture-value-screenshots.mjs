import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const baseUrl = process.env.SCREENSHOT_BASE_URL ?? 'http://127.0.0.1:4173'
const prefix = process.env.SCREENSHOT_PREFIX ?? 'after'
const outDir = process.env.SCREENSHOT_OUT_DIR ?? '/opt/cursor/artifacts'

const routes = [
  { slug: 'cheapest', path: '/best/cheapest-capacitor-live-updates/', scroll: '#included-capawesome-cloud' },
  { slug: 'best-live-updates', path: '/best/capacitor-live-updates/', scroll: '#value-for-money' },
  { slug: 'hotcodepush', path: '/alternatives/hotcodepush/', scroll: '#included-hotcodepush' },
  { slug: 'otakit', path: '/alternatives/otakit/', scroll: '#included-otakit' },
  { slug: 'expo', path: '/alternatives/expo/', scroll: '#included-expo-(eas)' },
  { slug: 'ionic-appflow', path: '/alternatives/ionic-appflow/', scroll: '#included-ionic-appflow' },
]

const viewports = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
for (const vp of viewports) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  for (const route of routes) {
    await page.goto(`${baseUrl}${route.path}`, { waitUntil: 'load', timeout: 120_000 })
    await page.waitForTimeout(800)
    if (route.scroll) {
      const id = route.scroll.replace(/^#/, '')
      const has = await page.evaluate((elementId) => !!document.getElementById(elementId), id)
      if (has) {
        await page.evaluate((elementId) => document.getElementById(elementId)?.scrollIntoView(), id)
        await page.waitForTimeout(400)
      }
    }
    const file = `${prefix}-value-${route.slug}-${vp.name}.png`
    await page.screenshot({ path: path.join(outDir, file) })
    console.log(file)
  }
  await context.close()
}
await browser.close()