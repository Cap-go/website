import type { IncludedInPriceRow } from '@/data/comparison/includedInPriceTypes'

export const CAPGO_INCLUDED_FEATURES = {
  liveUpdates: 'Live updates (OTA)',
  nativeBuilds: 'Native cloud builds',
  appStorePublishing: 'App Store publishing',
  observe: 'Capgo Observe (release health events)',
  pushNotifications: 'Native push notifications',
  unlimitedBandwidth: 'Unlimited update bandwidth',
  bandwidthNoMeter: 'Update bandwidth metering',
  unlimitedBandwidthShort: 'Unlimited bandwidth (Capgo)',
  codeSigning: 'Code signing and delta updates',
  progressiveRollouts: 'Progressive rollouts',
  channelsRollouts: 'Channels and rollouts',
  bandwidthOrStorage: 'Bandwidth or storage fees',
  automaticRollback: 'Automatic rollback',
  capacitorLiveUpdates: 'Capacitor live updates',
  overTheAirUpdates: 'Over-the-air updates',
  expoObserve: 'Expo Observe',
} as const

export const CAPGO_INCLUDED_VALUES = {
  onEveryPlan: 'Included on every plan',
  buildMinutes: 'Included build minutes on paid plans',
  observeLimits: 'Included event limits per plan',
  pushUnlimited: 'Unlimited on every plan',
  bandwidthUnlimited: 'Unlimited on every plan',
  bandwidthUnlimitedLong: 'Unlimited bandwidth on every plan',
  included: 'Included',
  rolloutsChannels: 'Included (channels and progressive rollout)',
} as const

export function capgoVs(competitor: string, feature: string, capgo: string): IncludedInPriceRow {
  return { feature, capgo, competitor }
}
