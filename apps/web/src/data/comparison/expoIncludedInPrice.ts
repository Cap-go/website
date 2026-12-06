import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'

export const expoIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'Expo (EAS)',
  competitorPricingLabel: 'expo.dev/pricing',
  competitorPricingUrl: 'https://expo.dev/pricing',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    { feature: 'Capacitor live updates', capgo: 'Included on every plan', competitor: 'Not listed for Capacitor (Expo targets React Native)' },
    { feature: 'Native cloud builds', capgo: 'Included build minutes on paid plans', competitor: 'EAS Build listed separately on expo.dev/pricing' },
    { feature: 'OTA updates (EAS Update)', capgo: 'Included on every plan', competitor: 'EAS Update listed separately on expo.dev/pricing' },
    { feature: 'Capgo Observe (release health events)', capgo: 'Included event limits per plan', competitor: 'Not listed on expo.dev/pricing' },
    { feature: 'Native push notifications', capgo: 'Unlimited on every plan', competitor: 'Not listed as bundled with EAS on expo.dev/pricing' },
    { feature: 'Unlimited bandwidth (Capgo)', capgo: 'Unlimited on every plan', competitor: 'Not listed on expo.dev/pricing for Capacitor' },
  ],
  gapNote:
    'Expo sells EAS Build, EAS Update, and Submit as separate meters for React Native. Capgo targets Capacitor with live updates, builds, notifications, and Observe on one plan per capgo.app/pricing. This page is for teams comparing Expo with a Capacitor path, not a dollar-for-dollar EAS bundle.',
}