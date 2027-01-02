import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { translatedTextAdvertisesRefundGuaranteeMarketing } from './forbidden-refund-guarantee-patterns.js'

const PRICING_LOCALES = ['en', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh']

function builtPricingDistPath(locale) {
  const distRoot = join(import.meta.dir, '..', 'dist')
  if (locale === 'en') return join(distRoot, 'pricing', 'index.html')
  return join(distRoot, locale, 'pricing', 'index.html')
}

test('built pricing HTML never advertises a refund or money-back guarantee in any locale', () => {
  for (const locale of PRICING_LOCALES) {
    const distPath = builtPricingDistPath(locale)
    if (!existsSync(distPath)) {
      throw new Error(`Missing ${distPath}. Run "bun run build:web" before this test.`)
    }
    const html = readFileSync(distPath, 'utf8')
    expect(
      translatedTextAdvertisesRefundGuaranteeMarketing(html, locale),
      `${locale} pricing (${distPath})`,
    ).toBe(false)
    // Catch English guarantee phrases left untranslated in localized HTML.
    if (locale !== 'en') {
      expect(
        translatedTextAdvertisesRefundGuaranteeMarketing(html, 'en'),
        `${locale} pricing must not leak English guarantee marketing`,
      ).toBe(false)
    }
  }
})

test('built English native-build HTML never advertises a refund or money-back guarantee', () => {
  const distPath = join(import.meta.dir, '..', 'dist', 'native-build', 'index.html')
  if (!existsSync(distPath)) {
    throw new Error(`Missing ${distPath}. Run "bun run build:web" before this test.`)
  }
  const html = readFileSync(distPath, 'utf8')
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing(html, 'en'),
    `en native-build (${distPath})`,
  ).toBe(false)
})