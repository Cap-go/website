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
    capgoVs('EAS Build listed separately on expo.dev/pricing', F.nativeBuilds, V.buildMinutes),
    capgoVs('EAS Update listed separately on expo.dev/pricing', F.easOta, V.onEveryPlan),
    capgoVs('Not listed on expo.dev/pricing', F.observe, V.observeLimits),
    capgoVs('Not listed as bundled with EAS on expo.dev/pricing', F.pushNotifications, V.pushUnlimited),
    capgoVs('Not listed on expo.dev/pricing for Capacitor', F.unlimitedBandwidthShort, V.bandwidthUnlimited),
  ],
  gapNote:
    'Expo sells EAS Build, EAS Update, and Submit as separate meters for React Native. Capgo targets Capacitor with live updates, builds, notifications, and Observe on one plan per capgo.app/pricing. This page is for teams comparing Expo with a Capacitor path, not a dollar-for-dollar EAS bundle.',
}