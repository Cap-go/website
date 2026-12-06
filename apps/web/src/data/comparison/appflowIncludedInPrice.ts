import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_INCLUDED_FEATURES as F, CAPGO_INCLUDED_VALUES as V, capgoVs } from '@/data/comparison/capgoIncludedCopy'

export const appflowIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'Ionic Appflow',
  competitorPricingLabel: 'Ionic Appflow wind-down notice',
  competitorPricingUrl: 'https://ionic.io/blog/the-future-of-ionics-commercial-products',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Listed for existing customers (no new sales after February 2025)', 'Live updates for Capacitor', V.onEveryPlan),
    capgoVs('Listed historically for Appflow customers', F.nativeBuilds, V.buildMinutes),
    capgoVs('Not listed on the Ionic wind-down post', F.observe, V.observeLimits),
    capgoVs('Not listed on the Ionic wind-down post', F.pushNotifications, V.pushUnlimited),
    capgoVs('Not listed on the Ionic wind-down post', F.appStorePublishing, V.onEveryPlan),
    capgoVs('Not accepting new customers (February 2025)', 'New customer sign-up', 'Open'),
  ],
  gapNote:
    'Appflow is winding down with access ending December 31, 2027. Capgo is an active replacement with builds, updates, Observe, and notifications on current plans. Existing Appflow contracts are not priced here.',
}