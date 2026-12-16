// Marketing phrases that contradict non-refundable paid subscriptions (see /return/).
// Used on English dist HTML and English message keys; per-locale patterns guard translated output.
export const FORBIDDEN_REFUND_GUARANTEE_EN =
  /money-back guarantee|14-day guarantee|14-day satisfaction guarantee|satisfaction guarantee|refund guarantee|geld-zurück-garantie/i

/** @type {Record<string, RegExp>} */
export const FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE = {
  de: /geld-zurück-garantie|geld zurück garantie/i,
  es: /garantía de devolución|devolución del dinero|reembolso garantizado|garantía de reembolso/i,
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