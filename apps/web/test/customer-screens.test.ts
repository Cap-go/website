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
      const file = Bun.file(new URL(`../public/customer-screens/${slug}-${index}.webp`, import.meta.url))
      const image = await sharp(await file.arrayBuffer()).metadata()
      expect([image.width, image.height]).toEqual([648, 1404])
    }
  }
})
