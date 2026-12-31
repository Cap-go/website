import { splitLocalePath } from './localizedLegacyPathRedirect'

/** Query keys ignored when building translation cache keys (tracking must not bust locale cache). */
export const IGNORED_TRANSLATION_QUERY_KEYS = new Set([
  '_',
  '_branch_match_id',
  '_branch_referrer',
  '_gl',
  '_hsenc',
  '_hsmi',
  'bust',
  'cache_bust',
  'cachebust',
  'cachebuster',
  'cb',
  'fbclid',
  'first_touch_path',
  'first_touch_type',
  'gad_source',
  'gbraid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'msclkid',
  'nocache',
  'offer',
  'pricing_exp',
  'probe',
  'rand',
  'random',
  'ref',
  'ref_src',
  'session',
  'session_id',
  'sessionid',
  'signup_source',
  't',
  'ts',
  'twclid',
  'v',
  'wbraid',
  'yclid',
])

/** Generic query keys used by modular pricing CTAs on register pages; ignored only on register paths. */
export const REGISTER_IGNORED_TRANSLATION_QUERY_KEYS = new Set(['addons', 'interval', 'scale'])

export function isTranslationRegisterPath(pathname?: string): boolean {
  if (!pathname) return false
  const { path } = splitLocalePath(pathname)
  const normalizedPath = path.toLowerCase()
  return normalizedPath === '/register' || normalizedPath === '/register/'
}

export function shouldIgnoreTranslationQueryParam(name: string, pathname?: string): boolean {
  const normalizedName = name.toLowerCase()
  if (normalizedName.startsWith('utm_') || IGNORED_TRANSLATION_QUERY_KEYS.has(normalizedName)) {
    return true
  }
  return isTranslationRegisterPath(pathname) && REGISTER_IGNORED_TRANSLATION_QUERY_KEYS.has(normalizedName)
}

export function normalizedTranslationSearchParams(requestUrl: URL): URLSearchParams {
  const entries: [string, string][] = []
  requestUrl.searchParams.forEach((value, name) => {
    if (!shouldIgnoreTranslationQueryParam(name, requestUrl.pathname)) entries.push([name, value])
  })

  entries.sort(([leftName, leftValue], [rightName, rightValue]) => leftName.localeCompare(rightName) || leftValue.localeCompare(rightValue))

  const params = new URLSearchParams()
  for (const [name, value] of entries) {
    params.append(name, value)
  }
  return params
}

/**
 * Query for language links in translated pages. Requests with different pricing selections share one cached page, so a
 * selection must never be written into it. /register/ restores each visitor's own selection from their storage instead.
 */
export function languageLinkSearch(requestUrl: URL): string {
  const params = new URLSearchParams(requestUrl.search)
  const isRegister = isTranslationRegisterPath(requestUrl.pathname)
  const selectionKeys = [...params.keys()].filter((name) => {
    const key = name.toLowerCase()
    return key === 'pricing_exp' || (isRegister && REGISTER_IGNORED_TRANSLATION_QUERY_KEYS.has(key))
  })
  if (selectionKeys.length === 0) return requestUrl.search
  for (const name of selectionKeys) params.delete(name)
  const search = params.toString()
  return search ? `?${search}` : ''
}
