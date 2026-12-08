import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: '4-3-design-spam-resolved-after-new-features-and-proof-of-android-version-but-new-build-required',
  batchId: 'batch-42',
  sortOrder: 176,
  title:
    'A 4.3 Design Spam rejection was cleared after new features, a demo video and proof of the Android version, but the app still needed a new build',
  guidelineLabel: 'Guideline 4.3 Design Spam',
  tags: ['4-3'],
  platform: 'iOS',
  body: "A developer's app was rejected under Guideline 4.3 Design Spam. The developer added some new features, then replied to App Review with a video showing what the app does and screenshots proving ownership of the same app on Google Play. App Review answered that the 4.3 rejection had been resolved, but that it could not continue because the app's status was Prepare for Submission, and asked for a new build. The developer said clearing 4.3 had taken a long time. After a tip in the replies that the app had to go back to Waiting for Review, the developer uploaded a new build and submitted it.",
  resolution:
    'The 4.3 rejection was resolved, but the app was not approved yet. The new build was waiting for review at time of posting.',
  lesson:
    'When 4.3 hits an app that is genuinely yours and already exists on another platform, proof helps. Show the distinct features in a short video and show that you own the existing listing. A resolved message is not an approval, so check the app status in App Store Connect, submit a build right away and mention the resolved 4.3 thread in the review notes.',
}