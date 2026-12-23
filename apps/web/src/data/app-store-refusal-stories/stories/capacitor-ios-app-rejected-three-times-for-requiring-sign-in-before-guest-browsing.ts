import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'capacitor-ios-app-rejected-three-times-for-requiring-sign-in-before-guest-browsing',
  batchId: 'batch-56',
  sortOrder: 218,
  title:
    'Capacitor iOS app rejected three times for requiring sign-in on account-free flows after only unlocking one screen',
  guidelineLabel: 'Account-free browsing / login requirement (guideline number not stated)',
  tags: ['5-1-1', 'login-requirement'],
  platform: 'iOS',
  body: 'A developer shipping a web-backed logistics app to iOS with Capacitor hit three consecutive App Store rejections. On the third round, App Review rejected the build for forcing users to sign in before accessing features that did not require an account. After an earlier rejection on the same issue, the developer had opened only a single screen to logged-out visitors and assumed the requirement was satisfied, leaving other non-account flows still behind the login gate.',
  resolution:
    'The developer audited the entire app for the same pattern, let guests browse core screens without signing in, and restricted the login prompt to saving data or paying. The resubmission was approved.',
  lesson:
    'Never patch only the one screen a reviewer cited. When App Review flags a forced login wall, audit every navigation path so guests can explore non-account features and only hit sign-in when saving or paying. For Capacitor apps, keeping guest flows clean also makes shipping routine web fixes smoother.',
}