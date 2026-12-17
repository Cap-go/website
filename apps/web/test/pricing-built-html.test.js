import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE,
  FORBIDDEN_REFUND_GUARANTEE_EN,
} from './forbidden-refund-guarantee-patterns.js'

const PRICING_LOCALES = ['en', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh']

function builtPricingDistPath(locale) {
  const distRoot = join(import.meta.dir, '..', 'dist')
  if (locale === 'en') return join(distRoot, 'pricing', 'index.html')
  return join(distRoot, locale, 'pricing', 'index.html')
}

function forbiddenPatternForLocale(locale) {
  if (locale === 'en') return FORBIDDEN_REFUND_GUARANTEE_EN
  const pattern = FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE[locale]
  if (!pattern) throw new Error(`Missing forbidden refund-guarantee pattern for locale: ${locale}`)
  return pattern
}

test('built pricing HTML never advertises a refund or money-back guarantee in any locale', () => {
  for (const locale of PRICING_LOCALES) {
    const distPath = builtPricingDistPath(locale)
    if (!existsSync(distPath)) {
      throw new Error(`Missing ${distPath}. Run "bun run build:web" before this test.`)
    }
    const html = readFileSync(distPath, 'utf8')
    const pattern = forbiddenPatternForLocale(locale)
    expect(html, `${locale} pricing (${distPath})`).not.toMatch(pattern)
    // Catch English guarantee phrases left untranslated in localized HTML.
    if (locale !== 'en') {
      expect(html, `${locale} pricing must not leak English guarantee marketing`).not.toMatch(FORBIDDEN_REFUND_GUARANTEE_EN)
    }
  }
})

test('built English native-build HTML never advertises a refund or money-back guarantee', () => {
  const distPath = join(import.meta.dir, '..', 'dist', 'native-build', 'index.html')
  if (!existsSync(distPath)) {
    throw new Error(`Missing ${distPath}. Run "bun run build:web" before this test.`)
  }
  const html = readFileSync(distPath, 'utf8')
  expect(html, `en native-build (${distPath})`).not.toMatch(FORBIDDEN_REFUND_GUARANTEE_EN)
})