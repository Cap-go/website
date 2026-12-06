import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'

export const cheapestIncludedBlocks: IncludedInPriceBlock[] = [
  {
    competitorName: 'Capawesome Cloud',
    competitorPricingLabel: 'capawesome.io/pricing',
    competitorPricingUrl: 'https://capawesome.io/pricing/',
    capgoPricingUrl: CAPGO_PRICING_URL,
    rows: [
      { feature: 'Live updates (OTA)', capgo: 'Included on every plan', competitor: 'Included on Standard and above' },
      { feature: 'Native cloud builds', capgo: 'Included build minutes on paid plans', competitor: '200 build minutes included on Standard' },
      { feature: 'App Store publishing', capgo: 'Included on every plan', competitor: 'Listed on Standard plan compare table' },
      { feature: 'Capgo Observe (release health events)', capgo: 'Included event limits per plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Native push notifications', capgo: 'Unlimited on every plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Unlimited update bandwidth', capgo: 'Unlimited on every plan', competitor: 'Listed: unlimited data transfer on plans (fair use)' },
      { feature: 'Code signing and delta updates', capgo: 'Included', competitor: 'Listed on plan compare table' },
    ],
    gapNote:
      'Capawesome Standard bundles live updates, builds, and publishing from $19/month. Capgo paid plans also include Observe events and native notifications per capgo.app/pricing. At 10,000 users Capawesome Standard is $19/month versus Capgo Maker $33/month billed yearly, so raw list price is not always lower on Capgo. Compare the price table below for your user count.',
  },
  {
    competitorName: 'HotCodePush',
    competitorPricingLabel: 'hotcodepush.com/pricing',
    competitorPricingUrl: 'https://hotcodepush.com/pricing',
    capgoPricingUrl: CAPGO_PRICING_URL,
    rows: [
      { feature: 'Live updates (OTA)', capgo: 'Included on every plan', competitor: 'Included on every plan (free for 1,000 monthly active devices)' },
      { feature: 'Native cloud builds', capgo: 'Included build minutes on paid plans', competitor: 'Not listed on their pricing page' },
      { feature: 'App Store publishing', capgo: 'Included on every plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Capgo Observe (release health events)', capgo: 'Included event limits per plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Native push notifications', capgo: 'Unlimited on every plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Progressive rollouts', capgo: 'Included', competitor: 'Listed on pricing page for every plan' },
      { feature: 'Update bandwidth metering', capgo: 'Unlimited on every plan', competitor: 'Not metered on pricing page (fair use)' },
    ],
    gapNote:
      'HotCodePush is OTA-only on its pricing page. Matching Capgo means adding build, publish, Observe, and notification tooling separately. HotCodePush often wins on raw OTA price at 1K and 10K users in the table below.',
  },
  {
    competitorName: 'OtaKit',
    competitorPricingLabel: 'otakit.app pricing',
    competitorPricingUrl: 'https://otakit.app/#pricing',
    capgoPricingUrl: CAPGO_PRICING_URL,
    rows: [
      { feature: 'Live updates (OTA)', capgo: 'Included on every plan', competitor: 'Included (pay per updates delivered)' },
      { feature: 'Native cloud builds', capgo: 'Included build minutes on paid plans', competitor: 'Not listed on their pricing page' },
      { feature: 'App Store publishing', capgo: 'Included on every plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Capgo Observe (release health events)', capgo: 'Included event limits per plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Native push notifications', capgo: 'Unlimited on every plan', competitor: 'Not listed on their pricing page' },
      { feature: 'Channels and rollouts', capgo: 'Included', competitor: 'Listed on otakit.app product page' },
      { feature: 'Bandwidth or storage fees', capgo: 'Unlimited bandwidth on every plan', competitor: 'Pricing page: no bandwidth or storage fees listed' },
    ],
    gapNote:
      'OtaKit charges for updates delivered, not a full release platform. Capgo includes builds, publishing, Observe, and notifications on paid plans. OtaKit is often lower on raw price at 100K and 1M users when assuming four releases per month.',
  },
]