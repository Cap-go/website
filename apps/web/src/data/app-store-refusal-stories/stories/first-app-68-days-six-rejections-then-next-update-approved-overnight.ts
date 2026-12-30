import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-app-68-days-six-rejections-then-next-update-approved-overnight',
  batchId: 'batch-62',
  sortOrder: 234,
  title: 'A first app took 68 days and six rejections to reach the App Store, then its next update was approved overnight',
  guidelineLabel: 'Guidelines 2.1, 2.1(a), 2.1(b), 2.3.7, 5.1.1 and 1.1.6 across six rejections',
  tags: ['endless-review', '2-1'],
  platform: 'iOS',
  body: 'A developer submitted a first app on October 3. The first rejection came on October 13 under Guideline 2.1, because the reviewer could not sign in with the demo account. The next round took about 13 days and ended with two issues: screenshots that mentioned a price, under 2.3.7, and the way the app asked for camera access, under 5.1.1. The round after that also took about 13 days, and Apple said it could not finish the review because in-app purchase products tied to coins had not been submitted, under 2.1(b). On December 2 the reviewer could not find the option to log in with an existing account, under 2.1(a). On December 7 Apple asked for a demo handle for sign up, under 2.1. On December 8 Apple again flagged price references in screenshots and said the in-app purchases were mislabeled as Apple Pay, under 1.1.6. Each fix sent the build back into the queue.',
  resolution:
    'The app was approved on December 10, 68 days after the first submission. The next update, sent on the evening of December 27, moved to In Review at 4:16 the next morning, was approved 18 minutes later and was ready for distribution at 8:59, about ten hours from submission to approval.',
  lesson:
    'Most of these rejections were about review access and metadata, not code. Before a first submission, check that the demo account works, that every login path is easy to find, that all in-app purchases are submitted with the build, and that screenshots show no prices. Fixing one round at a time can turn weeks of review into months.',
}