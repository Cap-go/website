import type { AlternativeCompetitor } from './types'

export const hotcodepush: AlternativeCompetitor = {
  slug: 'hotcodepush',
  name: 'HotCodePush',
  category: 'live-updates',
  publishedAt: '2026-12-05',
  updatedAt: '2026-12-05',
  metaTitle: 'Best HotCodePush Alternative in 2026 | Capgo',
  metaDescription:
    'Compare HotCodePush and Capgo for Capacitor live updates: device-based pricing vs MAU plans, React Native support, native builds, rollback, and open source.',
  keywords: 'HotCodePush alternative, HotCodePush vs Capgo, Capacitor live updates, Capawesome HotCodePush, OTA pricing',
  eyebrow: 'HotCodePush vs Capgo',
  heading: 'HotCodePush vs Capgo: Capacitor live updates compared',
  lead:
    'HotCodePush is a pay-as-you-go OTA service from the same company as Capawesome. It is strong for small fleets and React Native teams. Capgo targets Capacitor production apps that also need native cloud builds, store publishing, and release health data.',
  verdict:
    'Choose HotCodePush when you want the first 1,000 monthly active devices free and a simple $1 per 1,000 price for updates only. Choose Capgo when you need Capacitor live updates plus native builds, store publishing, and Observe on one plan.',
  status: 'OTA updates (Capawesome brand)',
  sources: [
    { label: 'HotCodePush pricing', href: 'https://hotcodepush.com/pricing' },
    { label: 'Capawesome pricing (organization)', href: 'https://capawesome.io/pricing/' },
    { label: 'Capgo pricing (Markdown)', href: 'https://capgo.app/pricing.md' },
  ],
  rows: {
    pricing: {
      text: 'Free for 1,000 monthly active devices, then $1 per 1,000 devices. Minimum paid invoice $5/month. Spending cap from $5 to $10,000. Prices in USD before VAT.',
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
      text: 'Standard support channels listed on the site. Enterprise adds SLA credits, SSO, DPA, and an account manager.',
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
      text: 'HotCodePush keeps 1,000 monthly active devices free with every feature. Capgo offers a 14-day trial and pay-as-you-go credits but no free plan.',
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
    'You need native cloud builds and store publishing in the same account as live updates.',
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
    {
      name: 'Capgo',
      text: 'Capacitor live updates with native builds, Observe, and pay-as-you-go credits from $5.',
      href: 'https://capgo.app',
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
        'For updates only at small scale, often yes: 1,000 devices are free and 10,000 devices list at about $10/month on hotcodepush.com. Capgo is often lower per user at 100,000 devices and above, never bills bandwidth, and includes native builds. See the price table at /best/cheapest-capacitor-live-updates/.',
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
}