import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import {
  CAPGO_INCLUDED_FEATURES as F,
  CAPGO_INCLUDED_VALUES as V,
  capgoVs,
} from '@/data/comparison/capgoIncludedCopy'

export const hotcodepushIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'HotCodePush',
  competitorPricingLabel: 'hotcodepush.com/pricing',
  competitorPricingUrl: 'https://hotcodepush.com/pricing',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Included on every plan (free for 1,000 monthly active devices)', F.liveUpdates, V.onEveryPlan),
    capgoVs('Not listed on their pricing page', F.nativeBuilds, V.buildMinutes),
    capgoVs('Not listed on their pricing page', F.appStorePublishing, V.onEveryPlan),
    capgoVs('Not listed on their pricing page', F.observe, V.observeLimits),
    capgoVs('Not listed on their pricing page', F.pushNotifications, V.pushUnlimited),
    capgoVs('Listed on pricing page for every plan', F.progressiveRollouts, V.included),
    capgoVs('Not metered on pricing page (fair use)', F.bandwidthNoMeter, V.bandwidthUnlimited),
  ],
  gapNote:
    'HotCodePush is OTA-only on its pricing page. Matching Capgo means adding build, publish, Observe, and notification tooling separately. HotCodePush often wins on raw OTA price at 1K and 10K users in the table below.',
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
    'HotCodePush pricing covers OTA delivery well at small device counts. It does not list native builds, store publishing, Observe-style release health, or push notifications. To match Capgo you would keep or add CI for binaries, store submission, notifications, and release analytics elsewhere. HotCodePush can still be cheaper on raw OTA price at some tiers in the table below.',
}