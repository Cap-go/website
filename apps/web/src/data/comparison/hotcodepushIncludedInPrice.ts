import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import {
  CAPGO_INCLUDED_FEATURES as F,
  CAPGO_INCLUDED_VALUES as V,
  capgoVs,
} from '@/data/comparison/capgoIncludedCopy'

const HOTCODEPUSH_ANALYTICS =
  'HotCodePush: OTA update analytics (applied, failed, skipped, rolled back) per hotcodepush.com/features/analytics'

export const hotcodepushIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'HotCodePush',
  competitorPricingLabel: 'the HotCodePush pricing page',
  competitorPricingUrl: 'https://hotcodepush.com/pricing',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Included on every plan (free for 1,000 monthly active devices)', F.liveUpdates, V.onEveryPlan),
    capgoVs('Not listed on their pricing page', F.nativeBuilds, V.buildMinutes),
    capgoVs('Not listed on their pricing page', F.appStorePublishing, V.onEveryPlan),
    capgoVs(HOTCODEPUSH_ANALYTICS, F.observe, V.observeLimits),
    capgoVs('Not listed on their pricing page', F.pushNotifications, V.pushUnlimited),
    capgoVs('Listed on pricing page for every plan', F.progressiveRollouts, V.included),
    capgoVs('Not metered on pricing page (fair use)', F.bandwidthNoMeter, V.bandwidthUnlimited),
  ],
  gapNote:
    'HotCodePush pricing covers OTA delivery with release analytics on every plan (hotcodepush.com/features/analytics). Matching Capgo still means adding native builds and store publishing separately. HotCodePush often wins on raw OTA price at 1K and 10K users in the table below.',
}

export const hotcodepushIncludedInPriceDetailed: IncludedInPriceBlock = {
  ...hotcodepushIncludedInPrice,
  rows: [
    ...hotcodepushIncludedInPrice.rows.slice(0, 5),
    capgoVs('Listed: rollouts and auto-pause on every plan', F.progressiveRollouts, V.rolloutsChannels),
    capgoVs('Listed: rollback on the device on every plan', F.automaticRollback, V.included),
    capgoVs(
      'Listed: releases, data transfer, and storage not metered (fair use)',
      F.bandwidthNoMeter,
      V.bandwidthUnlimitedLong,
    ),
  ],
  gapNote:
    'HotCodePush pricing covers OTA delivery and documents release analytics (applied, failed, skipped, rolled back). It does not list native builds or store publishing. To match Capgo you would add CI for binaries and store submission elsewhere. HotCodePush can still be cheaper on raw OTA price at some tiers in the table below.',
}