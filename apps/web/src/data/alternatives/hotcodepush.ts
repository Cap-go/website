import { CAPGO_PRICING_URL } from '@/data/comparison/includedInPriceTypes'
import type { AlternativeCompetitor } from './types'

export const hotcodepush: AlternativeCompetitor = {
  slug: 'hotcodepush',
  name: 'HotCodePush',
  category: 'live-updates',
  publishedAt: '2026-12-05',
  updatedAt: '2026-12-06',
  metaTitle: 'Best HotCodePush Alternative in 2026 | Capgo',
  metaDescription:
    'Compare HotCodePush and Capgo for Capacitor live updates: device-based pricing vs MAU plans, React Native support, native builds, rollback, and open source.',
  keywords: 'HotCodePush alternative, HotCodePush vs Capgo, Capacitor live updates, Capawesome HotCodePush, OTA pricing',
  eyebrow: 'HotCodePush vs Capgo',
  heading: 'HotCodePush vs Capgo: Capacitor live updates compared',
  lead:
    'HotCodePush is a pay-as-you-go OTA service from the same company as Capawesome. It is strong for small fleets and React Native teams. Capgo targets Capacitor production apps that also need native cloud builds, store publishing, and release health data.',
  verdict:
    'Choose HotCodePush when you want up to 1,000 monthly active devices free on the free plan and about $10/month at 10,000 devices on the vendor pricing slider for updates only. Choose Capgo when you need Capacitor live updates plus native builds, store publishing, and Observe on one plan.',
  status: 'OTA updates (Capawesome brand)',
  sources: [
    { label: 'HotCodePush pricing', href: 'https://hotcodepush.com/pricing' },
    { label: 'Capawesome pricing (organization)', href: 'https://capawesome.io/pricing/' },
    { label: 'Capgo pricing (Markdown)', href: 'https://capgo.app/pricing.md' },
  ],
  rows: {
    pricing: {
      text: 'Free plan covers up to 1,000 monthly active devices. Paid plans bill $1 per 1,000 devices (every device counts), with a $5/month minimum invoice. The pricing slider lists $10 at 10,000 devices. Spending cap from $5 to $10,000. Prices in USD before VAT.',
      sources: [1],
    },
    ota: {
      text: 'Rollouts with auto-pause, on-device rollback, code signing, delta updates, preview channels, and updates scoped to compatible native builds. Supports React Native, Expo, Capacitor, and Cordova.',
      sources: [1],
    },
    native_builds: {
      text: 'Updates only. No native iOS or Android build service on HotCodePush.',
      sources: [1],
    },
    frameworks: {
      text: 'React Native, Expo, Capacitor, and Cordova.',
      sources: [1, 2],
    },
    open_source: {
      text: 'Hosted service from Capawesome. Client tooling is documented on hotcodepush.com; Capgo updater plugin is MPL-2.0 with an AGPL-3.0 backend you can self-host.',
      sources: [1],
    },
    rollback: {
      text: 'Automatic rollback when an update does not report ready in time. Manual rollback from the console or CLI.',
      sources: [1],
    },
    support: {
      text: 'Standard support channels listed on the site. SLA credits and SSO come with every paid plan. Enterprise adds custom invoicing, an account manager, and longer retention.',
      sources: [1],
    },
    company: {
      text: 'HotCodePush is a brand of Capawesome (Genz IT Solutions GmbH, Germany), the same organization behind Capawesome Cloud.',
      sources: [1, 2],
    },
  },
  better: [
    {
      title: 'You need a permanent free tier for devices',
      text: 'HotCodePush keeps 1,000 monthly active devices free with every safety feature (SSO, audit logs, and webhooks require a paid plan). Capgo offers a 14-day trial and pay-as-you-go credits but no free plan.',
      sources: [1],
    },
    {
      title: 'You also ship React Native or Expo',
      text: 'HotCodePush lists React Native and Expo alongside Capacitor. Capgo is Capacitor-first and does not host React Native updates.',
      sources: [1],
    },
    {
      title: 'You only need OTA and already have CI for native builds',
      text: 'HotCodePush prices only active devices that check for updates. You keep your existing pipeline for store binaries.',
      sources: [1],
    },
  ],
  notFor: [
    'Capgo has no free plan after the trial, while HotCodePush stays free for 1,000 monthly active devices.',
  ],
  alternatives: [
    {
      name: 'Capawesome Cloud',
      text: 'Live updates and native builds for Capacitor from the same company as HotCodePush, on Standard plans from $19/month.',
      href: 'alternatives/capawesome',
    },
    {
      name: 'OtaKit',
      text: 'MIT-licensed Capacitor live updates with a free tier billed by updates delivered, not devices.',
      href: 'alternatives/otakit',
    },
  ],
  migration: {
    title: 'Move from HotCodePush to Capgo',
    lead: 'Both tools update the web layer. You swap the updater plugin, ship one store release, and point CI at Capgo for bundle uploads.',
    steps: [
      {
        title: 'Install the Capgo updater',
        html: 'Remove the HotCodePush updater package, then run <code>bunx @capgo/cli@latest init</code> to add <code>@capgo/capacitor-updater</code>.',
      },
      {
        title: 'Ship one store release',
        html: 'Publish a new binary so devices download the Capgo plugin. Keep <code>notifyAppReady()</code> on startup.',
      },
      {
        title: 'Upload bundles with Capgo',
        html: 'Replace HotCodePush upload steps with <code>bunx @capgo/cli@latest bundle upload --channel production</code>.',
      },
    ],
  },
  faq: [
    {
      question: 'Is HotCodePush the same company as Capawesome?',
      answer:
        'Yes. HotCodePush is listed as a Capawesome brand on capawesome.io pricing. Capawesome Cloud and HotCodePush are separate products with different pricing models.',
    },
    {
      question: 'Is HotCodePush cheaper than Capgo?',
      answer:
        'For updates only at small scale, often yes: 1,000 devices are free and 10,000 devices list at about $10/month on hotcodepush.com. At 100,000 devices HotCodePush lists about $100/month versus Capgo Team $83/month billed yearly; OtaKit can be lower at the same user counts when assuming four releases per month (updates delivered = users × 4). Capgo never bills bandwidth and includes native builds. See Capacitor live update pricing compared in Related links.',
    },
    {
      question: 'Does HotCodePush build iOS and Android apps?',
      answer: 'No. HotCodePush is OTA only. Capgo Builder compiles and signs native binaries in the cloud and can submit them to the stores.',
    },
    {
      question: 'Does Capgo support React Native like HotCodePush?',
      answer: 'No. Capgo serves Capacitor, Ionic, Cordova, and Electron. React Native teams should compare HotCodePush, Expo EAS Update, or Revopush.',
    },
  ],
  includedInPrice: {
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
      { feature: 'Progressive rollouts', capgo: 'Included (channels and progressive rollout)', competitor: 'Listed: rollouts and auto-pause on every plan' },
      { feature: 'Automatic rollback', capgo: 'Included', competitor: 'Listed: rollback on the device on every plan' },
      { feature: 'Update bandwidth metering', capgo: 'Unlimited bandwidth on every plan', competitor: 'Listed: releases, data transfer, and storage not metered (fair use)' },
    ],
    gapNote:
      'HotCodePush pricing covers OTA delivery well at small device counts. It does not list native builds, store publishing, Observe-style release health, or push notifications. To match Capgo you would keep or add CI for binaries, store submission, notifications, and release analytics elsewhere. HotCodePush can still be cheaper on raw OTA price at some tiers in the table below.',
  },
}