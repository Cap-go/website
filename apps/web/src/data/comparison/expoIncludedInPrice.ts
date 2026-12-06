import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_INCLUDED_FEATURES as F, CAPGO_INCLUDED_VALUES as V, capgoVs } from '@/data/comparison/capgoIncludedCopy'

export const expoIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'Expo (EAS)',
  competitorPricingLabel: 'expo.dev/pricing',
  competitorPricingUrl: 'https://expo.dev/pricing',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Not listed for Capacitor (Expo targets React Native)', F.capacitorLiveUpdates, V.onEveryPlan),
    capgoVs('Every plan includes Expo Build per expo.dev/pricing', F.nativeBuilds, V.buildMinutes),
    capgoVs('Send updates to 1K MAUs on Free; tiers vary by plan per expo.dev/pricing', F.overTheAirUpdates, V.onEveryPlan),
    capgoVs('Access to Observe on every plan; 100K included events/month on Free', F.expoObserve, V.observeLimits),
    capgoVs('Not listed as bundled with Expo plans on expo.dev/pricing', F.pushNotifications, V.pushUnlimited),
    capgoVs('100 GiB global edge bandwidth on Free; overage priced per expo.dev/pricing', F.unlimitedBandwidthShort, V.bandwidthUnlimited),
  ],
  gapNote:
    'Expo and the Expo SDK are free and open source (MIT license). Every plan includes Expo Build, Expo Submit, Expo Update, and CI/CD Workflows per expo.dev/pricing. Plans differ in included credit, queue priority, concurrency, included monthly active users for updates, and support. Expo targets React Native; this page is for teams comparing Expo with a Capacitor path, not a dollar-for-dollar bundle.',
}