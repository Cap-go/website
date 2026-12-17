import { expect, test } from 'bun:test'
import sharp from 'sharp'
import { customerApps, featuredCustomerLogos } from '../src/config/customerApps'
import screens from '../src/config/customerScreens.json'

test('each preview has a customer logo and two matching 19.5:9 Google Play screens', async () => {
  const logos = new Set([...customerApps.map((app) => app.icon), ...featuredCustomerLogos.map((app) => `/logo_cloud/${app.slug}_logo.webp`)])
  expect(screens).toHaveProperty('snowqueen')
  for (const [slug, source] of Object.entries(screens)) {
    expect(new URL(source).origin).toBe('https://play.google.com')
    expect(logos.has(`/logo_cloud/${slug}_logo.webp`)).toBe(true)
    for (const index of [1, 2]) {
      const file = Bun.file(new URL(`../src/customer-screens/${slug}-${index}.webp`, import.meta.url))
      const image = await sharp(await file.arrayBuffer()).metadata()
      expect([image.width, image.height]).toEqual([648, 1404])
    }
  }
})

async function checkGestureArea(image: Buffer, name: string) {
  const footer = await sharp(image).extract({ left: 603, top: 2556, width: 1, height: 66 }).greyscale().raw().toBuffer()
  const indicator = [...footer.keys()].filter((y) => Math.abs(footer[y] - footer[0]) > 85)
  expect([indicator[0], indicator.at(-1)], name).toEqual([27, 41])
}

test('all generated app screens align the clock, battery and home indicator', async () => {
  const { contentStart, renderCustomerScreen } = await import('../src/lib/renderCustomerScreen')
  const reference = await Bun.file(new URL('../public/date-picker/screenshots/ios-date-picker.png', import.meta.url)).arrayBuffer()
  async function bounds(input: Buffer) {
    const { data, info } = await sharp(input).extract({ left: 0, top: 0, width: 1206, height: 186 }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    return [
      [120, 320],
      [1000, 1120],
    ]
      .map(([start, end]) => {
        let left = info.width,
          right = 0,
          top = info.height,
          bottom = 0
        for (let y = 0; y < info.height; y++)
          for (let x = start; x < end; x++) {
            const i = (y * info.width + x) * 3
            if (Math.max(...[0, 1, 2].map((c) => Math.abs(data[i + c] - data[c]))) < 55) continue
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
          }
        return [left, top, right, bottom]
      })
      .flat()
  }
  const native = await bounds(Buffer.from(reference))
  for (const slug of Object.keys(contentStart) as (keyof typeof contentStart)[]) {
    for (const index of [1, 2]) {
      const image = await renderCustomerScreen(slug, index)
      const metadata = await sharp(image).metadata()
      expect([metadata.width, metadata.height]).toEqual([1206, 2622])
      await checkGestureArea(image, slug + '-' + index)
      const actual = await bounds(image)
      // Allow WebP antialiasing to round a boundary by one physical pixel.
      expect(Math.max(...actual.map((value, i) => Math.abs(value - native[i]))), slug + '-' + index).toBeLessThanOrEqual(1)
    }
  }
}, 30000)
