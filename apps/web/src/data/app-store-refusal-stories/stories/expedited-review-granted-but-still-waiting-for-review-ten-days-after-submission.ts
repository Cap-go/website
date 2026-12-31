import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'expedited-review-granted-but-still-waiting-for-review-ten-days-after-submission',
  batchId: 'batch-50',
  sortOrder: 200,
  title: 'Apple said yes to an expedited review, but the app was still Waiting for Review ten days after it was submitted',
  guidelineLabel: 'Review delay (no guideline cited)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: 'A developer submitted the same app to both stores. Google approved the public release in two days. On iOS the app was submitted on December 3, and on December 11 the developer requested an expedited review, which Apple granted. Two days later the status still said Waiting for Review.',
  resolution:
    'At time of posting the iOS app was still Waiting for Review, ten days after submission. No final outcome was shared.',
  lesson:
    'An approved expedite request is not a promise of a fast review, especially in busy periods. Submit early, plan launch dates around the iOS approval rather than the Android one, and save expedite requests for a real deadline with a clear reason.',
}