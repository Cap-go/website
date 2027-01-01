import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-version-waited-12-days-rejected-for-unused-code-resubmitted-in-30-minutes-still-waiting-on-day-24',
  batchId: 'batch-64',
  sortOrder: 241,
  title:
    'A first version waited 12 days, was rejected for unused code, was fixed and resubmitted within 30 minutes, and was still waiting for review on day 24',
  guidelineLabel: 'Unused code in the build (guideline number not shared)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: "A developer submitted version 1.0 of an iOS app on December 7, ahead of the holidays, and waited 12 days for a review. On December 19 the app was rejected because the build contained unused code. The developer removed that code and resubmitted about 30 minutes after the rejection. On December 26, the developer had to send a cease and desist to a copycat app that used the developer's demo footage to promote itself and had been approved and gone live.",
  resolution: 'On December 31, 24 days after the first submission, the fixed build was still waiting for review.',
  lesson:
    'A fast fix does not guarantee a fast second review. Remove dead code, unused frameworks and leftover features before the first submission, leave several weeks of buffer around holiday launches, and keep dated originals of your demo videos and assets so you can act quickly if someone copies them.',
}
