import { getRelativeLocaleUrl as getAstroRelativeLocaleUrl } from 'astro:i18n'
import { resolveLegacyPathRedirect } from '../../../shared/legacyPathRedirects'

const localePrefixPattern = /^\/(?:de|es|fr|id|it|ja|ko|zh)(?=\/|$)/

function splitPathSuffix(value: string): { pathname: string; suffix: string } {
  const suffixIndex = value.search(/[?#]/)
  if (suffixIndex === -1) return { pathname: value, suffix: '' }
  return {
    pathname: value.slice(0, suffixIndex),
    suffix: value.slice(suffixIndex),
  }
}

function stripLocalePrefix(pathname: string): string {
  const stripped = pathname.replace(localePrefixPattern, '')
  return stripped || '/'
}

function rewriteRedirectPath(pathname: string): string {
  const legacyTarget = resolveLegacyPathRedirect(pathname)
  if (legacyTarget) return legacyTarget
  if (pathname === '/docs/cli/overview' || pathname === '/docs/cli/overview/') return '/docs/cli/'
  if (pathname === '/docs/getting-started' || pathname === '/docs/getting-started/') return '/docs/getting-started/quickstart/'
  if (pathname === '/docs/plugin/api' || pathname === '/docs/plugin/api/') return '/docs/plugins/updater/api/'
  if (pathname === '/docs/cli/cloud-build' || pathname.startsWith('/docs/cli/cloud-build/')) {
    return pathname.replace(/^\/docs\/cli\/cloud-build(?=\/|$)/, '/docs/builder')
  }
  return pathname
}

function withTrailingSlash(pathname: string): string {
  if (pathname === '/' || pathname.endsWith('/')) return pathname
  if (/\.[a-z0-9]{2,8}$/i.test(pathname) && !pathname.endsWith('.html')) return pathname
  return `${pathname}/`
}

export function canonicalizeInternalPath(value = ''): string {
  if (!value || value === '/') return '/'
  if (value.startsWith('#')) return value

  const { pathname, suffix } = splitPathSuffix(value)
  const sourceHashIndex = suffix.indexOf('#')
  const query = sourceHashIndex === -1 ? suffix : suffix.slice(0, sourceHashIndex)
  const sourceHash = sourceHashIndex === -1 ? '' : suffix.slice(sourceHashIndex)
  const rootedPathname = pathname.startsWith('/') ? pathname : `/${pathname}`
  const rewritten = rewriteRedirectPath(stripLocalePrefix(rootedPathname))
  const hashIndex = rewritten.indexOf('#')
  const pathOnly = hashIndex === -1 ? rewritten : rewritten.slice(0, hashIndex)
  const hash = hashIndex === -1 ? '' : rewritten.slice(hashIndex)
  const canonicalPathname = withTrailingSlash(pathOnly)

  return `${canonicalPathname}${query}${hash || sourceHash}`
}

function pathHasFileExtension(pathname: string): boolean {
  return /\.[a-z0-9]{2,8}$/i.test(pathname)
}

export function getRelativeLocaleUrl(locale: string, path = ''): string {
  if (/^https?:\/\//i.test(path)) return path
  const canonical = canonicalizeInternalPath(path)
  const { pathname: canonicalPathname, suffix: canonicalSuffix } = splitPathSuffix(canonical)
  const relativePath = getAstroRelativeLocaleUrl(locale, canonicalPathname)
  const { pathname, suffix: astroSuffix } = splitPathSuffix(relativePath)
  const suffix = canonicalSuffix || astroSuffix
  const pathnameNoSlash = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  let normalizedPathname = pathname
  if (
    pathHasFileExtension(pathnameNoSlash) &&
    !pathnameNoSlash.endsWith('.html') &&
    pathname.endsWith('/')
  ) {
    normalizedPathname = pathnameNoSlash
  }
  return `${normalizedPathname}${suffix}`
}

export function getAbsoluteLocaleUrl(baseUrl: string, locale: string, path = ''): string {
  const relative = getRelativeLocaleUrl(locale, path)
  if (/^https?:\/\//i.test(relative)) return relative
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return new URL(relative, normalizedBase).toString()
}
