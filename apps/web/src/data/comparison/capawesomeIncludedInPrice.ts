import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_INCLUDED_FEATURES as F, CAPGO_INCLUDED_VALUES as V, capgoVs } from '@/data/comparison/capgoIncludedCopy'

export const capawesomeIncludedInPrice: IncludedInPriceBlock = {
  competitorName: 'Capawesome Cloud',
  competitorPricingLabel: 'the Capawesome pricing page',
  competitorPricingUrl: 'https://capawesome.io/pricing/',
  capgoPricingUrl: CAPGO_PRICING_URL,
  rows: [
    capgoVs('Included on Standard and above', F.liveUpdates, V.onEveryPlan),
    capgoVs('200 build minutes included on Standard', F.nativeBuilds, V.buildMinutes),
    capgoVs('Listed on Standard plan compare table', F.appStorePublishing, V.onEveryPlan),
    capgoVs('Not listed on their pricing page', F.observe, V.observeLimits),
    capgoVs('Not listed on their pricing page', F.pushNotifications, V.pushUnlimited),
    capgoVs('Listed: unlimited data transfer on plans (fair use)', F.unlimitedBandwidth, V.bandwidthUnlimited),
    capgoVs('Listed on plan compare table', F.codeSigning, V.included),
  ],
  gapNote:
    'Capawesome Standard bundles live updates, builds, and publishing from $19/month. Capgo paid plans also include Observe events and native notifications per capgo.app/pricing. At 10,000 users Capawesome Standard is $19/month versus Capgo Maker $33/month billed yearly, so raw list price is not always lower on Capgo. Compare the price table below for your user count.',
}