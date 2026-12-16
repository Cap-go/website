import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'update-rejected-2-1-b-subscriptions-already-approved-resolved-in-review-thread-without-new-build',
  batchId: 'batch-51',
  sortOrder: 201,
  title:
    'After 8 days in the queue, an update was rejected under 2.1(b) because its subscriptions were not submitted, even though all four were already approved and live',
  guidelineLabel: 'Guideline 2.1(b) Performance, App Completeness',
  tags: ['2-1', 'endless-review'],
  platform: 'iOS',
  body: 'A developer waited 8 days for an app update to be reviewed. The answer was a rejection under Guideline 2.1(b), App Completeness, saying that one or more of the In-App Purchase products had not been submitted for review, and asking the developer to submit the products and upload a new binary. In App Store Connect, all 4 of the subscriptions were already marked as approved and were already live on the App Store, and the update did not introduce any new subscriptions.',
  resolution:
    'The developer replied in the App Review thread and explained that all 4 subscriptions were already approved and live. App Review resolved the rejection without asking for another build.',
  lesson:
    'A 2.1(b) rejection about In-App Purchases that were not submitted can be wrong when the subscriptions are already approved. Check their status in App Store Connect before building again. If they are already approved, reply in the review thread and say so, since the rejection can be cleared without a new binary.',
}