import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'third-app-stuck-in-review-ten-days-two-support-contacts-unanswered',
  batchId: 'batch-38',
  sortOrder: 164,
  title: 'A developer whose first two apps were reviewed in under 48 hours watched the third sit in review for more than ten days with no answer from Support',
  guidelineLabel: 'Review delay (no guideline cited)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: 'A developer already had two apps on the App Store, and neither review had ever taken more than 48 hours. The next app went into review on November 21 and then nothing happened. No approval, no rejection, no message. They contacted Apple Support twice, on November 27 and November 29, and got no response to either. More than ten days after submitting, the app was still waiting.',
  resolution:
    'No answer at time of posting. Other developers suggested checking App Store Connect for an unanswered message from App Review, using the App Review contact form instead of general Support, requesting an expedited review, and keeping the same build in the queue because a new submission may restart the wait. One said an expedite request sent after a week got their apps approved the next day.',
  lesson:
    'A fast track record on earlier apps says nothing about the next review, especially around holidays. General Support usually cannot move a review. Check for a pending App Review question first, then use the App Review contact form or an expedite request, and plan launch dates with a buffer of a couple of weeks.',
}