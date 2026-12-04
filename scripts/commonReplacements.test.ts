import { expect, test } from 'bun:test'
import { commonReplacements } from './commonReplacements'

test('commonReplacements fixes domain typos without corrupting prose, MIME types, or backlink URLs', () => {
  expect(commonReplacements('Visit capgoapp for updates')).toBe('Visit capgo.app for updates')
  expect(commonReplacements('A gift for gifted developers using libpng and image/png')).toBe(
    'A gift for gifted developers using libpng and image/png',
  )
  expect(commonReplacements('Check https://example.com/gift-guide and https://example.com/webp-tools')).toBe(
    'Check https://example.com/gift-guide and https://example.com/webp-tools',
  )
})
