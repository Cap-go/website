import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-release-rejected-for-launch-crash-ios-27-sdk-uiscene-life-cycle-config-flag',
  batchId: 'batch-60',
  sortOrder: 228,
  title:
    'First iOS release rejected for crashing at launch because the iOS 27 SDK requires the UIScene life cycle',
  guidelineLabel: 'Guideline not stated (crash at launch)',
  tags: ['2-1'],
  platform: 'iOS',
  body: 'A developer submitted the first release of an iOS app and received a rejection because the app crashed immediately at launch during review. The developer had not modified the launch code. Apps built with the iOS 27 SDK are required to adopt the UIScene life cycle, and the project did not have it configured.',
  resolution:
    'Enabling the required UIScene life cycle took a single configuration flag. The developer applied the fix; the outcome of the resubmission was not shared at the time of posting.',
  lesson:
    'New iOS SDK requirements can break app startup on a clean install even when your launch code has not changed. Run a fresh install smoke test on the latest SDK runtime and verify your UIScene configuration before submitting.',
}