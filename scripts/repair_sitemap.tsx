import { XMLParser } from 'fast-xml-parser'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SitemapStream, streamToPromise } from 'sitemap'
import { isGonePath } from '../apps/shared/gonePaths.ts'
import { resolveLegacyPathRedirect } from '../apps/shared/legacyPathRedirects.ts'
import { pluginMarketingRedirectsToDocs } from '../apps/shared/pluginMarketingRedirects.ts'
import { expandEnglishSitemapUrls, type SitemapUrlMeta } from '../apps/shared/sitemapI18n.ts'
import { createNodeTranslationStoreFromEnv } from './sitemapR2Store.ts'
import { defaultLocale, locales } from '../apps/web/src/services/locale'

type SitemapUrl = SitemapUrlMeta

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const HOSTNAME = 'https://capgo.app'
const EXCLUDED_SITEMAP_PATHS = new Set(['/tools/ios-udid-finder/result/', '/featured/', '/404/', '/410/'])

// Paths that public/_redirects sends elsewhere must not be listed: a sitemap should only contain final 200 URLs.
function loadRedirectedPaths(): Set<string> {
  const redirectsPath = join(ROOT, 'apps/web/public/_redirects')
  const redirected = new Set<string>()
  if (!existsSync(redirectsPath)) return redirected
  for (const line of readFileSync(redirectsPath, 'utf8').split('\n')) {
    const [source, , status] = line.trim().split(/\s+/)
    if (!source?.startsWith('/') || source.includes('*') || source.includes(':')) continue
    if (status && !/^30[1278]$/.test(status)) continue
    redirected.add(source.endsWith('/') ? source : `${source}/`)
  }
  return redirected
}

const REDIRECTED_SITEMAP_PATHS = loadRedirectedPaths()

const parser = new XMLParser()

function stripLocalePath(pathname: string): string {
  for (const locale of locales) {
    if (pathname === `/${locale}`) return '/'
    if (pathname.startsWith(`/${locale}/`)) return pathname.slice(locale.length + 1) || '/'
  }
  return pathname
}

function localizedUrl(loc: string, locale: string): string {
  const url = new URL(loc)
  const basePath = stripLocalePath(url.pathname)
  url.pathname = locale === defaultLocale ? basePath : basePath === '/' ? `/${locale}/` : `/${locale}${basePath}`
  return url.toString()
}

function isAllowedSitemapUrl(item: SitemapUrl): boolean {
  const url = new URL(item.loc)
  const pathname = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`
  const basePath = stripLocalePath(pathname)
  const pluginMatch = /^\/plugins\/([^/]+)\/$/.exec(basePath)
  if (pluginMatch && pluginMarketingRedirectsToDocs(pluginMatch[1])) return false
  if (basePath.startsWith('/why/') || basePath.includes('/plugins/tailwind-capacitor/demo/shell/')) return false
  if (resolveLegacyPathRedirect(basePath)) return false
  return !EXCLUDED_SITEMAP_PATHS.has(basePath) && !REDIRECTED_SITEMAP_PATHS.has(basePath) && !isGonePath(pathname) && !isGonePath(basePath)
}

function canonicalEnglishUrls(urls: SitemapUrl[]): SitemapUrl[] {
  const expanded = new Map<string, SitemapUrl>()

  for (const item of urls) {
    const loc = localizedUrl(item.loc, defaultLocale)
    if (!expanded.has(loc)) expanded.set(loc, { ...item, loc })
  }

  return [...expanded.values()].sort((left, right) => left.loc.localeCompare(right.loc))
}

function appendSupportedLanguagePaths(content: string): string {
  const localizedPaths = locales
    .filter((locale) => locale !== defaultLocale)
    .map((locale) => `/${locale}/`)
    .join(', ')

  return [
    content.trimEnd(),
    '',
    '## Supported language paths',
    '',
    `The canonical English source is served at /. Translated pages are served at request time for these language prefixes: ${localizedPaths}.`,
    '',
  ].join('\n')
}

function resolveDistDir(appName: 'web' | 'docs'): string {
  const distRoot = join(ROOT, 'apps', appName, 'dist')
  const clientDist = join(distRoot, 'client')
  return existsSync(clientDist) ? clientDist : distRoot
}

const WEB_DIST = resolveDistDir('web')
const DOCS_DIST = resolveDistDir('docs')

export async function normalizeSitemap(inputPath: string, outputPath = inputPath, options?: { expandLocales?: boolean }): Promise<boolean> {
  if (!existsSync(inputPath)) return false

  const xmlData = readFileSync(inputPath, 'utf-8')
  const jsonObj = parser.parse(xmlData)
  const rawUrls = jsonObj?.urlset?.url
  let sitemapUrls: SitemapUrl[] = []
  if (Array.isArray(rawUrls)) {
    sitemapUrls = rawUrls
  } else if (rawUrls) {
    sitemapUrls = [rawUrls]
  }

  const urls = canonicalEnglishUrls(sitemapUrls.filter(isAllowedSitemapUrl))
  const expandLocales = options?.expandLocales ?? true
  const store = expandLocales ? await createNodeTranslationStoreFromEnv() : undefined
  const expanded = expandLocales ? await expandEnglishSitemapUrls(urls, store) : urls
  const smStream = new SitemapStream({ hostname: HOSTNAME })

  expanded.forEach((item) => {
    smStream.write({
      url: item.loc,
      lastmod: item.lastmod,
      changefreq: item.changefreq,
      priority: item.priority,
      ...(item.links ? { links: item.links } : {}),
    })
  })

  smStream.end()
  const sitemap = await streamToPromise(smStream)
  writeFileSync(outputPath, sitemap.toString(), 'utf-8')
  return true
}

if (import.meta.main) {
  if (process.argv.includes('--docs')) {
    if (!(await normalizeSitemap(join(DOCS_DIST, 'sitemap-docs-0.xml'), undefined, { expandLocales: false }))) throw new Error('Missing docs sitemap')
  } else {
    const sitemapEntries: string[] = []
    if (await normalizeSitemap(join(WEB_DIST, 'sitemap-0.xml'))) sitemapEntries.push(`${HOSTNAME}/sitemap-0.xml`)
    // Docs deploy independently, so this entry must not depend on a local docs build.
    sitemapEntries.push(`${HOSTNAME}/sitemap-docs-0.xml`)
    for (const docsArtifact of ['llms.txt', 'llms-full.txt']) {
      const sourcePath = join(DOCS_DIST, docsArtifact)
      if (existsSync(sourcePath)) writeFileSync(join(WEB_DIST, docsArtifact), appendSupportedLanguagePaths(readFileSync(sourcePath, 'utf-8')), 'utf-8')
    }
    const sitemapIndex = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...sitemapEntries.map((loc) => `  <sitemap><loc>${loc}</loc></sitemap>`),
      '</sitemapindex>',
      '',
    ].join('\n')
    writeFileSync(join(WEB_DIST, 'sitemap-index.xml'), sitemapIndex, 'utf-8')
  }
}
