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
  finax: 90,
  nx: 40,
  vella: 115,
  poplin: 90,
  remnote: 130,
  vaia: 130,
  styleseat: 130,
  pizza_hut: 130,
  '360player': 130,
  vestwell: 130,
  sd_worx: 130,
  happypal: 130,
  slovak_lines: 130,
  revel: 90,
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

type Customer = keyof typeof screens
// Trim embedded system controls before adding a single shared gesture area.
const bottomCrop: Partial<Record<Customer, [number, number]>> = {
  burgerfi: [77, 77],
  cinchpro: [53, 11],
  gartner_health: [35, 10],
  kpmg_davos: [8, 8],
  rocket_lawyer: [45, 10],
  nordea_campus: [13, 0],
  food_and_co: [4, 0],
  volvo: [4, 0],
}
const gestureHeight = 66

// Source frames sometimes include the outer phone behind rounded navigation bars.
// Limit cleanup to the blank margins outside the controls.
const footerCorners: Partial<Record<Customer, [number, number]>> = {
  bad_daddys: [134, 69],
  boston_pizza: [46, 22],
  cinchpro: [39, 43],
  gartner_health: [70, 38],
  rocket_lawyer: [135, 105],
  snowqueen: [95, 119],
  suez: [87, 73],
}

function renderGestureArea(slug: Customer, data: Buffer, contentWidth: number) {
  // Sample the footer away from the original screen corners and navigation icons.
  const start = data.length - contentWidth * 3
  const whiteFooter = ['snowqueen', 'cinchpro', 'food_and_co', 'volvo', 'boston_pizza'].includes(slug)
  const background = whiteFooter ? Buffer.alloc(3, 255) : Buffer.from(data.subarray(start + 300, start + 303))
  const [cornerWidth, cornerHeight] = footerCorners[slug] ?? [0, 0]
  for (let y = 0; y < cornerHeight; y++) {
    const inset = y < 35 ? cornerWidth : Math.min(42, cornerWidth)
    const row = start - y * contentWidth * 3
    data.fill(background, row, row + inset * 3)
    data.fill(background, row + (contentWidth - inset) * 3, row + contentWidth * 3)
  }
  const [r, g, b] = background
  const ink = r * 0.299 + g * 0.587 + b * 0.114 > 150 ? 'black' : 'white'
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${gestureHeight}">
    <rect width="100%" height="100%" fill="rgb(${r},${g},${b})"/>
    <rect x="402" y="27" width="402" height="15" rx="7.5" fill="${ink}"/>
  </svg>`)
}

function prepareHeader(slug: Customer, data: Buffer, contentWidth: number) {
  // Sample the header away from the back button.
  const background = Buffer.from(data.subarray(300, 303))
  // Clear the original rounded corners before extending the header to the frame edges.
  const dining = slug === 'food_and_co' || slug === 'volvo'
  if (slug === 'suez' || dining) {
    const corner = dining ? 32 : 78
    for (let y = 0; y < corner; y++) {
      const row = y * contentWidth
      data.fill(background, row * 3, (row + corner) * 3)
      data.fill(background, (row + contentWidth - corner) * 3, (row + contentWidth) * 3)
    }
  }
  if (slug === 'nordea_campus' || slug === 'scania') {
    for (let y = 0; y < 150; y++) data.fill(background, ((y + 1) * contentWidth - 15) * 3, (y + 1) * contentWidth * 3)
  }
  // Remove the embedded camera in the dining apps.
  if (dining) {
    for (let y = 0; y < 148; y++) data.fill(background, (y * contentWidth + contentWidth - 174) * 3, (y + 1) * contentWidth * 3)
  }
  return background
}

async function renderStatusBar(slug: Customer, data: Buffer, contentWidth: number, left: number, background: Buffer) {
  const light = background[0] * 0.299 + background[1] * 0.587 + background[2] * 0.114 > 150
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
    const column = Math.min(contentWidth - 1, Math.max(0, x - left))
    for (let c = 0; c < 3; c++) {
      const color = slug === 'kpmg_davos' ? data[column * 3 + c] : background[c]
      bar[i + c] = Math.round(color + Math.max(0, alpha) * ((island || light ? 0 : 255) - color))
    }
  }
  return bar
}

export async function renderCustomerScreen(slug: Customer, index: number) {
  const offset = contentStart[slug]
  const bottom = bottomCrop[slug]?.[index - 1] ?? 0
  const contentHeight = height - statusHeight - gestureHeight
  const { data, info } = await sharp(root + 'src/customer-screens/' + slug + '-' + index + '.webp')
    .extract({ left: 0, top: offset, width: 648, height: 1404 - offset - bottom })
    .resize({ height: contentHeight, width, fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const left = Math.floor((width - info.width) / 2)
  const background = prepareHeader(slug, data, info.width)
  const bar = await renderStatusBar(slug, data, info.width, left, background)
  // Extend only edge pixels into the gutters so neither navigation nor content is stretched.
  const gestureArea = renderGestureArea(slug, data, info.width)
  return sharp(data, { raw: info })
    .extend({ left, right: width - info.width - left, top: height - info.height - gestureHeight, bottom: gestureHeight, extendWith: 'copy' })
    .composite([
      { input: bar, raw: { width, height: statusHeight, channels: 3 }, left: 0, top: 0 },
      { input: gestureArea, left: 0, top: height - gestureHeight },
    ])
    .webp({ quality: 90 })
    .toBuffer()
}
