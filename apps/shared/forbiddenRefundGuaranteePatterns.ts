// Marketing phrases that contradict non-refundable paid subscriptions (see /return/).
// Used on English dist HTML, message keys, and translation-worker segment memory checks.
export const FORBIDDEN_REFUND_GUARANTEE_EN =
  /money-back guarantee|14-day guarantee|14-day satisfaction guarantee|satisfaction guarantee|refund guarantee|geld-zurück-garantie/i

/** Per-locale patterns for translated marketing copy (lowercase matching in callers). */
export const FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE: Record<string, RegExp> = {
  de: /geld-zurück-garantie|geld zurück garantie/i,
  es: /garantía de devolución|garantia de reembolso|garantía de reembolso|reembolso garantizado/i,
  fr: /garantie de remboursement|remboursement garanti|satisfait ou remboursé/i,
  id: /garansi uang kembali|jaminan uang kembali/i,
  it: /garanzia di rimborso|rimborso garantito|soddisfatti o rimborsati|soddisfatto o rimborsato/i,
  ja: /返金保証|満足保証/i,
  ko: /환불 보장|환불보장|만족 보장/i,
  zh: /退款保证|退款保證|满意保证|滿意保證|无理由退款/i,
}

const localeAlternation = Object.values(FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE)
  .map((pattern) => `(?:${pattern.source})`)
  .join('|')

export const FORBIDDEN_REFUND_GUARANTEE_ALL = new RegExp(
  `${FORBIDDEN_REFUND_GUARANTEE_EN.source}|${localeAlternation}`,
  'i',
)

/** Segments whose English source is trial/pricing CTA copy (not general legal/policy prose). */
const REFUND_GUARANTEE_SCAN_SOURCE =
  /14[\s-]*day|free trial|\$0 today|credit card required|auto-?starts|unless canceled|trial.*card|direct_offer|money-back|satisfaction guarantee|refund guarantee|geld-zurück-garantie/i

const GUARANTEE_DENIAL_BEFORE_MATCH =
  /(?:\bno\b|\bnot\b|\bnever\b|\bwithout\b|\bsin\b|\bni\b|\bning[uú]n[ao]s?\b|\bsauf\b|\bpas de\b|\bkein(?:e|er|es)?\b|\bnon\b)\s*$/i

function textContainsForbiddenGuaranteeMarketing(text: string, pattern: RegExp): boolean {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  const re = new RegExp(pattern.source, flags)
  for (const match of text.matchAll(re)) {
    if (match.index === undefined) continue
    const before = text.slice(Math.max(0, match.index - 96), match.index)
    if (GUARANTEE_DENIAL_BEFORE_MATCH.test(before)) continue
    return true
  }
  return false
}

/** True when translated text advertises a refund or money-back guarantee (denials of a guarantee are ignored). */
export function translatedTextAdvertisesRefundGuaranteeMarketing(translated: string, locale: string): boolean {
  const text = translated.trim()
  if (!text) return false
  if (textContainsForbiddenGuaranteeMarketing(text, FORBIDDEN_REFUND_GUARANTEE_EN)) return true
  const localePattern = FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE[locale]
  return localePattern ? textContainsForbiddenGuaranteeMarketing(text, localePattern) : false
}

export function shouldScanSegmentSourceForRefundGuaranteeMarketing(source: string): boolean {
  const text = source.trim()
  if (!text) return false
  if (FORBIDDEN_REFUND_GUARANTEE_EN.test(text)) return true
  return REFUND_GUARANTEE_SCAN_SOURCE.test(text)
}

export function translatedSegmentAdvertisesRefundGuarantee(source: string, translated: string, locale: string): boolean {
  if (!shouldScanSegmentSourceForRefundGuaranteeMarketing(source)) return false
  return translatedTextAdvertisesRefundGuaranteeMarketing(translated, locale)
}