import type { IncludedInPriceRow } from '@/data/comparison/includedInPriceTypes'

export const CAPGO_INCLUDED_FEATURES = {
  liveUpdates: 'Live updates (OTA)',
  nativeBuilds: 'Native cloud builds',
  appStorePublishing: 'App Store publishing',
  observe: 'Release health analytics',
  pushNotifications: 'Native push notifications',
  unlimitedBandwidth: 'Unlimited update bandwidth',
  bandwidthNoMeter: 'Update bandwidth metering',
  updateBandwidth: 'Update bandwidth',
  codeSigning: 'Code signing and delta updates',
  progressiveRollouts: 'Progressive rollouts',
  channelsRollouts: 'Channels and rollouts',
  bandwidthOrStorage: 'Bandwidth or storage fees',
  automaticRollback: 'Automatic rollback',
  capacitorLiveUpdates: 'Capacitor live updates',
  overTheAirUpdates: 'Over-the-air updates',
} as const

export const CAPGO_INCLUDED_VALUES = {
  onEveryPlan: 'Included on every plan',
  buildMinutes: 'Included build minutes on paid plans',
  observeLimits: 'Capgo Observe: included event limits per plan',
  pushUnlimited: 'Native push notifications: unlimited on every plan',
  bandwidthUnlimited: 'Unlimited update bandwidth on every plan',
  bandwidthUnlimitedLong: 'Unlimited bandwidth on every plan',
  capgoBandwidthStorage:
    'Unlimited bandwidth on every plan; storage allowance per plan with GB-hour metering and overage per capgo.app/pricing',
  included: 'Included',
  rolloutsChannels: 'Included (channels and progressive rollout)',
} as const

export function capgoVs(competitor: string, feature: string, capgo: string): IncludedInPriceRow {
  return { feature, capgo, competitor }
}