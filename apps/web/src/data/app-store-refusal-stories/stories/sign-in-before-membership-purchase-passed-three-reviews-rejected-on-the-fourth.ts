import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'sign-in-before-membership-purchase-passed-three-reviews-rejected-on-the-fourth',
  batchId: 'batch-50',
  sortOrder: 197,
  title:
    'A sign in prompt before buying a membership passed App Review three times, then was rejected on the fourth',
  guidelineLabel: 'Sign in required before a purchase (guideline number not shared)',
  tags: ['login-requirement'],
  platform: 'iOS',
  body: "A developer's app showed a sheet asking users to sign in with Apple before they could start a membership. The same prompt had passed App Review on three earlier submissions. On the fourth submission, Apple rejected it.",
  resolution:
    "The team realized the in-app sign in could be skipped, because the membership purchase was already tied to the buyer's Apple ID. They resubmitted the same day, and the update went live eight days later.",
  lesson:
    'Passing review before does not lock in a flow, because each submission can land with a different reviewer. If a purchase does not need an account, let people buy without signing in, and offer sign in later as an optional extra.',
}