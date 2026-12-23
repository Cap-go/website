import { beforeAll, describe, expect, mock, test } from 'bun:test'
import { getLocaleRelativeUrl } from '../../../../node_modules/astro/dist/i18n/index.js'
import { defaultLocale, locales } from './locale'

const astroGetRelativeLocaleUrl = (locale: string, path?: string) =>
  getLocaleRelativeUrl({
    locale,
    path,
    base: '',
    trailingSlash: 'always',
    format: 'directory',
    defaultLocale,
    locales,
    domains: undefined,
    strategy: 'pathname-prefix-other-locales',
  })

mock.module('astro:i18n', () => ({
  getRelativeLocaleUrl: astroGetRelativeLocaleUrl,
}))

let getRelativeLocaleUrl: (locale: string, path?: string) => string

beforeAll(async () => {
  ;({ getRelativeLocaleUrl } = await import('./links'))
})

describe('getRelativeLocaleUrl', () => {
  test('keeps locale prefix on internal paths', () => {
    expect(getRelativeLocaleUrl('de', '/about/')).toBe('/de/about/')
    expect(getRelativeLocaleUrl('fr', '/')).toBe('/fr/')
    expect(getRelativeLocaleUrl('fr', '/#testimonials')).toBe('/fr/#testimonials')
    expect(getRelativeLocaleUrl('de', '/docs/builder/')).toBe('/de/docs/builder/')
    expect(getRelativeLocaleUrl('en', '/about/')).toBe('/about/')
  })

  test('omits trailing slash on non-.html file paths', () => {
    expect(getRelativeLocaleUrl('en', '/simulator.md')).toBe('/simulator.md')
    expect(getRelativeLocaleUrl('de', '/simulator.md')).toBe('/de/simulator.md')
  })

  test('passes through absolute http(s) URLs', () => {
    const url = 'https://console.capgo.app/settings/account/'
    expect(getRelativeLocaleUrl('de', url)).toBe(url)
  })

  test('localizes pathname only when hash or query is present', () => {
    const path = 'docs/live-updates/encryption/#capgo-key-vault-beta'
    expect(getRelativeLocaleUrl('en', path)).toBe('/docs/live-updates/encryption/#capgo-key-vault-beta')
    expect(getRelativeLocaleUrl('de', path)).toBe('/de/docs/live-updates/encryption/#capgo-key-vault-beta')
  })
})
