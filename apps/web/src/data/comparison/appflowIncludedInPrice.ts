import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_INCLUDED_FEATURES as F, CAPGO_INCLUDED_VALUES as V, capgoVs } from '@/data/comparison/capgoIncludedCopy'

export const appflowIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'Ionic Appflow',
  competitorPricingLabel: 'ionic.io blog announcement',
  competitorPricingUrl: 'https://ionic.io/blog/important-announcement-the-future-of-ionics-commercial-products',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Listed for existing customers (no new sales after February 2025)', 'Live updates for Capacitor', V.onEveryPlan),
    capgoVs('Listed historically for Appflow customers', F.nativeBuilds, V.buildMinutes),
    capgoVs('Not listed on the Ionic announcement', F.observe, V.observeLimits),
    capgoVs('Not listed on the Ionic announcement', F.pushNotifications, V.pushUnlimited),
    capgoVs('Not listed on the Ionic announcement', F.appStorePublishing, V.onEveryPlan),
    capgoVs('Not accepting new customers (February 2025)', 'New customer sign-up', 'Open'),
  ],
  gapNote:
    'Appflow is winding down with access ending December 31, 2027 per the Ionic announcement. Capgo is an active replacement with builds, updates, Observe, and notifications on current plans. Existing Appflow contracts are not priced here.',
}