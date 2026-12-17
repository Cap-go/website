import { existsSync } from 'node:fs'
import sharp from 'sharp'
import type screens from '../config/customerScreens.json'

// Native 402 × 874 pt iOS capture at 3x. Keep its actual clock, island and indicators.
const width = 1206
const height = 2622
const statusHeight = 186
const root = existsSync('apps/web/src/customer-screens') ? 'apps/web/' : ''
const status = sharp(root + 'public/date-picker/screenshots/ios-date-picker.png')
  .extract({ left: 0, top: 0, width, height: statusHeight })
  .removeAlpha()
  .raw()
  .toBuffer()

// First row of app content in each 648 × 1404 source, below embedded device chrome.
export const contentStart: Record<keyof typeof screens, number> = {
  bad_daddys: 48,
  boston_pizza: 57,
  burgerfi: 24,
  cinchpro: 45,
  food_and_co: 20,
  gartner_health: 100,
  kpmg_davos: 67,
  liberty_financial: 43,
  livance: 10,
  nordea_campus: 0,
  rocket_lawyer: 72,
  scania: 0,
  snowqueen: 101,
  suez: 7,
  volvo: 18,
}

export async function renderCustomerScreen(slug: keyof typeof screens, index: number) {
  const offset = contentStart[slug]
  const bottom = slug === 'burgerfi' ? 77 : slug === 'cinchpro' ? 16 : 0
  const contentHeight = height - statusHeight
  const { data, info } = await sharp(root + 'src/customer-screens/' + slug + '-' + index + '.webp')
    .extract({ left: 0, top: offset, width: 648, height: 1404 - offset - bottom })
    .resize({ height: contentHeight, width, fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  // Sample the header away from the back button. Remove the embedded camera in the dining apps.
  const background = Buffer.from(data.subarray(300, 303))
  // Clear the original rounded corners before extending the header to the frame edges.
  const dining = slug === 'food_and_co' || slug === 'volvo'
  if (slug === 'suez' || dining) {
    const corner = dining ? 32 : 78
    for (let y = 0; y < corner; y++) {
      const row = y * info.width
      data.fill(background, row * 3, (row + corner) * 3)
      data.fill(background, (row + info.width - corner) * 3, (row + info.width) * 3)
    }
  }
  if (slug === 'nordea_campus' || slug === 'scania') {
    for (let y = 0; y < 150; y++) data.fill(background, ((y + 1) * info.width - 15) * 3, (y + 1) * info.width * 3)
  }
  if (dining) {
    for (let y = 0; y < 148; y++) data.fill(background, (y * info.width + info.width - 174) * 3, (y + 1) * info.width * 3)
  }
  const light = background[0] * 0.299 + background[1] * 0.587 + background[2] * 0.114 > 150
  const left = Math.floor((width - info.width) / 2)
  const pixels = await status
  // Recover the native antialiasing against the reference background. The island
  // is black on either theme, while the time and indicators follow the header.
  const base = pixels[0]
  const bar = Buffer.alloc(pixels.length)
  for (let i = 0; i < bar.length; i += 3) {
    const x = (i / 3) % width
    const island = x > 400 && x < 808
    const alpha = island ? (base - pixels[i]) / base : (pixels[i] - base) / (255 - base)
    // KPMG uses a gradient, so continue each column into the safe area.
    const column = Math.min(info.width - 1, Math.max(0, x - left))
    for (let c = 0; c < 3; c++) {
      const color = slug === 'kpmg_davos' ? data[column * 3 + c] : background[c]
      bar[i + c] = Math.round(color + Math.max(0, alpha) * ((island || light ? 0 : 255) - color))
    }
  }
  // Extend only edge pixels into the gutters so neither navigation nor content is stretched.
  return sharp(data, { raw: info })
    .extend({ left, right: width - info.width - left, top: height - info.height, bottom: 0, extendWith: 'copy' })
    .composite([{ input: bar, raw: { width, height: statusHeight, channels: 3 }, left: 0, top: 0 }])
    .webp({ quality: 90 })
    .toBuffer()
}
