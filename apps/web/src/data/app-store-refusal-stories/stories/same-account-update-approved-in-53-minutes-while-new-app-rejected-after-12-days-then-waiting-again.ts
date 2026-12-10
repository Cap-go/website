import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'same-account-update-approved-in-53-minutes-while-new-app-rejected-after-12-days-then-waiting-again',
  batchId: 'batch-46',
  sortOrder: 187,
  title: 'Same developer account, two reviews: an update approved in 53 minutes, a new app stuck for almost a month',
  guidelineLabel: 'Endless review (rejection reason not stated)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: 'A developer with an established app, years on the App Store with strong ratings, was also trying to launch a brand new app from the same account. The new app went into review in mid November, sat there for 12 days, and came back rejected. The developer resubmitted the next day, and from then on it showed Waiting for Review with no sign that a review had even started. Meanwhile, on December 10, an update to the established app went from Waiting for Review to Ready for Distribution in 53 minutes.',
  resolution:
    'Still in Waiting for Review almost a month after the first submission at time of posting. Other developers suggested checking App Store Connect for an unsigned agreement or a missing build or metadata item that could be quietly blocking the submission, contacting App Review through the Contact Us form, and requesting an expedited review after two weeks.',
  lesson:
    'A good track record on one app does not carry over to a new one. First releases, especially ones with new in app purchases, can wait far longer than updates. Plan a launch date with weeks of slack, check that agreements, builds and metadata are all complete before you submit, and contact App Review once a submission has waited more than a week or two.',
}
