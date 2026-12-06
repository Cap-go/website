import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'

export const appflowIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'Ionic Appflow',
  competitorPricingLabel: 'Ionic Appflow wind-down notice',
  competitorPricingUrl: 'https://ionic.io/blog/the-future-of-ionics-commercial-products',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    { feature: 'Live updates for Capacitor', capgo: 'Included on every plan', competitor: 'Listed for existing customers (no new sales after February 2025)' },
    { feature: 'Native cloud builds', capgo: 'Included build minutes on paid plans', competitor: 'Listed historically for Appflow customers' },
    { feature: 'Capgo Observe (release health events)', capgo: 'Included event limits per plan', competitor: 'Not listed on the Ionic wind-down post' },
    { feature: 'Native push notifications', capgo: 'Unlimited on every plan', competitor: 'Not listed on the Ionic wind-down post' },
    { feature: 'App Store publishing', capgo: 'Included on every plan', competitor: 'Not listed on the Ionic wind-down post' },
    { feature: 'New customer sign-up', capgo: 'Open', competitor: 'Not accepting new customers (February 2025)' },
  ],
  gapNote:
    'Appflow is winding down with access ending December 31, 2027. Capgo is an active replacement with builds, updates, Observe, and notifications on current plans. Existing Appflow contracts are not priced here.',
}