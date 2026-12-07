import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_INCLUDED_FEATURES as F, CAPGO_INCLUDED_VALUES as V, capgoVs } from '@/data/comparison/capgoIncludedCopy'

export const otakitIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'OtaKit',
  competitorPricingLabel: 'the Otakit pricing page',
  competitorPricingUrl: 'https://otakit.app/#pricing',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Included (pay per updates delivered)', F.liveUpdates, V.onEveryPlan),
    capgoVs('Not listed on their pricing page', F.nativeBuilds, V.buildMinutes),
    capgoVs('Not listed on their pricing page', F.appStorePublishing, V.onEveryPlan),
    capgoVs('OtaKit: real-time analytics listed on otakit.app/#pricing', F.observe, V.observeLimits),
    capgoVs('OtaKit: free push notifications listed on otakit.app/#pricing', F.pushNotifications, V.pushUnlimited),
    capgoVs('Listed on otakit.app product page', F.channelsRollouts, V.included),
    capgoVs('Pricing page: no bandwidth or storage fees listed', F.bandwidthOrStorage, V.capgoBandwidthStorage),
  ],
  gapNote:
    'OtaKit charges for updates delivered and lists real-time analytics and free push notifications on otakit.app/#pricing. Capgo adds native builds and store publishing on paid plans. OtaKit is often lower on raw price at 100K and 1M users when assuming four releases per month.',
}

export const otakitIncludedInPriceDetailed: IncludedInPriceBlock = {
  ...otakitIncludedInPrice,
  rows: [
    capgoVs('Included (billed by updates delivered)', F.liveUpdates, V.onEveryPlan),
    ...otakitIncludedInPrice.rows.slice(1, 5),
    capgoVs('Listed on otakit.app product page', 'Release channels', V.included),
    capgoVs('Listed on otakit.app product page (safe rollouts)', 'Rollouts and rollback', V.included),
    capgoVs(
      'Pricing page: no bandwidth charges or storage fees listed',
      F.bandwidthOrStorage,
      V.capgoBandwidthStorage,
    ),
  ],
  gapNote:
    'OtaKit pricing covers update delivery plus real-time analytics and free push notifications per otakit.app/#pricing. It does not list native builds or store publishing. To match Capgo you would supply your own build and publish pipeline. OtaKit can still be cheaper on raw update billing at 100K and 1M users when assuming four releases per month.',
}