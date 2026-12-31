import { expect, test } from 'bun:test'
import { readyLocalesFromHtmlHreflang } from './sitemapHreflangHtml'

test('readyLocalesFromHtmlHreflang mirrors head alternate links', () => {
  const html = `<!doctype html><head>
    <link rel="alternate" hreflang="en" href="https://capgo.app/pricing/" />
    <link rel="alternate" hreflang="fr" href="https://capgo.app/fr/pricing/" />
    <link rel="alternate" hreflang="x-default" href="https://capgo.app/pricing/" />
  </head>`
  expect(readyLocalesFromHtmlHreflang(html)).toEqual(['en', 'fr'])
})