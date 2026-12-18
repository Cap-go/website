// Marketing phrases that contradict non-refundable paid subscriptions (see /return/).
// Used on English dist HTML, message keys, and translation-worker segment memory checks.
export const FORBIDDEN_REFUND_GUARANTEE_EN =
  /money-back guarantee|14-day guarantee|14-day satisfaction guarantee|satisfaction guarantee|refund guarantee|geld-zurück-garantie/i

/** Per-locale patterns for translated marketing copy (lowercase matching in callers). */
export const FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE: Record<string, RegExp> = {
  de: /geld-zurück-garantie|geld zurück garantie/i,
  es:
    /garantía de devolución|garantia de reembolso|garantía de reembolso|reembolso garantizado|devolución del dinero garantizada|devolucion del dinero garantizada|ofrecemos\s+devolución\s+del\s+dinero|devolución del dinero si no\s+est[aá]/i,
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

function negationClauseStart(text: string, matchStart: number): number {
  const windowStart = Math.max(0, matchStart - 40)
  const before = text.slice(windowStart, matchStart)
  let clauseStart = windowStart
  for (const separator of ['.', '!', '?', '。', '！', '？', ';', '；', ',', '，']) {
    const index = before.lastIndexOf(separator)
    if (index >= 0) clauseStart = Math.max(clauseStart, windowStart + index + 1)
  }
  return clauseStart
}

function denialSpanOverlapsMatch(denialStart: number, denialEnd: number, matchStart: number, matchEnd: number): boolean {
  return matchStart < denialEnd && matchEnd > denialStart
}

function clauseDenialPatternNegatesMatch(
  text: string,
  clauseStart: number,
  matchStart: number,
  matchEnd: number,
  pattern: RegExp,
): boolean {
  const segment = text.slice(clauseStart, matchEnd)
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  const re = new RegExp(pattern.source, flags)
  for (const m of segment.matchAll(re)) {
    if (m.index === undefined) continue
    const denialStart = clauseStart + m.index
    const denialEnd = clauseStart + m.index + m[0].length
    if (denialSpanOverlapsMatch(denialStart, denialEnd, matchStart, matchEnd)) return true
  }
  return false
}

const CHINESE_REFUND_GUARANTEE_SUFFIX = /退款保[证證]$/

function chineseRefundGuaranteeOccurrenceIsNegated(
  text: string,
  clauseStart: number,
  matchStart: number,
  matchEnd: number,
): boolean {
  const segment = text.slice(clauseStart, matchEnd)
  const denialPatterns = [
    /不提供退款保[证證]/,
    /[没沒]有退款保[证證]/,
    /(?:不|[没沒]有)提供[^退款保\n]{0,6}退款保[证證]/,
  ] as const
  for (const pat of denialPatterns) {
    const re = new RegExp(pat.source, 'g')
    for (const m of segment.matchAll(re)) {
      if (m.index === undefined || !CHINESE_REFUND_GUARANTEE_SUFFIX.test(m[0])) continue
      const deniedGuaranteeStart = clauseStart + m.index + m[0].length - 4
      const deniedGuaranteeEnd = clauseStart + m.index + m[0].length
      if (denialSpanOverlapsMatch(deniedGuaranteeStart, deniedGuaranteeEnd, matchStart, matchEnd)) return true
    }
  }
  return false
}

function isNegatedGuaranteePhrase(text: string, matchStart: number, matchEnd: number): boolean {
  const after = text.slice(matchEnd, Math.min(text.length, matchEnd + 64))
  const clauseStart = negationClauseStart(text, matchStart)

  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\b(sin|ni)\s+garant/i)) return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bno\s+ofrecemos\s+garant/i)) return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\b(no\s+ofrecemos|sin)\s+devolución del dinero/i))
    return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bno\s+se\s+garantiza/i)) return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bno\s+garantizamos/i)) return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bno\s+garant/i)) return true
  if (
    clauseDenialPatternNegatesMatch(
      text,
      clauseStart,
      matchStart,
      matchEnd,
      /\b(no|not|never|without)\s+(?:a\s+)?(?:money-?back\s+)?guarant/i,
    )
  )
    return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\b(no|not|never|without)\s+(?:a\s+)?refund\s+guarantee/i))
    return true
  if (
    clauseDenialPatternNegatesMatch(
      text,
      clauseStart,
      matchStart,
      matchEnd,
      /\b(no|not|never|without)\s+(?:a\s+)?(?:\d+-day\s+)?satisfaction\s+guarantee/i,
    )
  )
    return true
  if (
    clauseDenialPatternNegatesMatch(
      text,
      clauseStart,
      matchStart,
      matchEnd,
      /\b(kein|keine|keiner|keines)\s+geld(?:[\s-]+zurück)(?:[\s-]+garantie)?/i,
    )
  )
    return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\b(non|aucune?|pas\s+de|ning[uú]n[ao]?)\s+garanti/i))
    return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bpas\s+de\s+remboursement\s+garanti/i))
    return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\baucun\s+remboursement\s+garanti/i))
    return true
  if (
    clauseDenialPatternNegatesMatch(
      text,
      clauseStart,
      matchStart,
      matchEnd,
      /\b(sans|pas\s+de)\s+garanti\w*\s+(?:[«"]\s*)?satisfait ou remboursé/i,
    )
  )
    return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bsans\s+garanti/i)) return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\btidak\s+ada\s+(?:garansi|jaminan)/i)) return true
  if (clauseDenialPatternNegatesMatch(text, clauseStart, matchStart, matchEnd, /\bnon\s+è\s+prevista\s+alcuna\s+garanzia/i))
    return true
  if (chineseRefundGuaranteeOccurrenceIsNegated(text, clauseStart, matchStart, matchEnd)) return true

  if (/^(?:は|을|를)?\s*(?:ありません|いたしません|しません|提供しません|できません|없습니다|하지\s*않)/.test(after.trimStart())) {
    return true
  }

  return false
}

function textContainsForbiddenGuaranteeMarketing(text: string, pattern: RegExp): boolean {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  const re = new RegExp(pattern.source, flags)
  for (const match of text.matchAll(re)) {
    if (match.index === undefined) continue
    const matchEnd = match.index + match[0].length
    if (isNegatedGuaranteePhrase(text, match.index, matchEnd)) continue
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