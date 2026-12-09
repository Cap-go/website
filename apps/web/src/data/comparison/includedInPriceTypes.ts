export interface IncludedInPriceRow {
  feature: string
  capgo: string
  competitor: string
}

export interface IncludedInPriceBlock {
  competitorName: string
  competitorPricingLabel: string
  competitorPricingUrl: string
  capgoPricingUrl: string
  rows: IncludedInPriceRow[]
  /** What you would add or pay for elsewhere to match Capgo. Plain, sourced honesty only. */
  gapNote: string
}

export const CAPGO_PRICING_URL = 'https://capgo.app/pricing/'
export const CAPGO_PRICING_MD_URL = 'https://capgo.app/pricing.md'
export const INCLUDED_IN_PRICE_CHECKED_ON = '2026-12-06'