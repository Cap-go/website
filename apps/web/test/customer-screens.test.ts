import { expect, test } from 'bun:test'
import { customerApps, featuredCustomerLogos } from '../src/config/customerApps'
import screens from '../src/config/customerScreens.json'

test('each preview has a customer logo and two local WebP screenshots', async () => {
  const logos = new Set([...customerApps.map((app) => app.icon), ...featuredCustomerLogos.map((app) => `/logo_cloud/${app.slug}_logo.webp`)])
  for (const slug of Object.keys(screens)) {
    expect(logos.has(`/logo_cloud/${slug}_logo.webp`)).toBe(true)
    for (const index of [1, 2]) {
      const file = Bun.file(new URL(`../public/customer-screens/${slug}-${index}.webp`, import.meta.url))
      expect(await file.slice(8, 12).text()).toBe('WEBP')
    }
  }
})
