import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'two-updates-rejected-for-stale-privacy-label-after-removing-tracking-sdks-approved-without-new-build',
  batchId: 'batch-56',
  sortOrder: 217,
  title:
    'Two iOS updates rejected in one week over stale App Privacy labels after removing all tracking SDKs, both approved with no new build',
  guidelineLabel: 'App Privacy label / tracking declaration (guideline number not stated)',
  tags: ['5-1-2', 'metadata'],
  platform: 'iOS',
  body: 'An iOS developer had two separate app updates rejected by App Review in the same week even though neither binary had a code issue. The developer had already stripped all tracking SDKs out of both apps, but the older App Store Connect privacy labels still declared that the apps tracked users. Because the metadata no longer matched the actual binary behavior, App Review bounced both submissions.',
  resolution:
    'The developer explained the removed tracking SDKs and outdated privacy declaration in a short reply in App Store Connect. Both updates were approved without uploading a new build.',
  lesson:
    'Whenever you remove an analytics or ad SDK, audit your App Store Connect App Privacy questionnaire before submitting. Mismatched tracking labels can block clean builds even when the code itself is compliant.',
}