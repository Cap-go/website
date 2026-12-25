/**
 * Query keys ignored when building translation cache keys (tracking must not bust locale cache).
 * `pricing_exp`, `scale`, `addons` and `interval` carry the modular pricing selection, which only client scripts read.
 */
export const IGNORED_TRANSLATION_QUERY_KEYS = new Set([
  '_branch_match_id',
  '_branch_referrer',
  '_gl',
  '_hsenc',
  '_hsmi',
  'addons',
  'fbclid',
  'first_touch_path',
  'first_touch_type',
  'gad_source',
  'gbraid',
  'gclid',
  'igshid',
  'interval',
  'mc_cid',
  'mc_eid',
  'msclkid',
  'pricing_exp',
  'ref',
  'ref_src',
  'scale',
  'session',
  'session_id',
  'sessionid',
  'signup_source',
  'twclid',
  'wbraid',
  'yclid',
])

export function shouldIgnoreTranslationQueryParam(name: string): boolean {
  const normalizedName = name.toLowerCase()
  return normalizedName.startsWith('utm_') || IGNORED_TRANSLATION_QUERY_KEYS.has(normalizedName)
}
