import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'photo-vault-rejected-for-hiding-features-from-review-approved-after-walkthrough-appeal',
  batchId: 'batch-62',
  sortOrder: 235,
  title: 'A photo vault app was rejected for hiding features from review, even though hiding things is what it does',
  guidelineLabel: 'Hidden features (guideline number not shared)',
  tags: ['2-3-1'],
  platform: 'iOS',
  body: "A developer's photo vault app was rejected because App Review said it was hiding features from review. The app's whole purpose is to keep private photos out of sight, so the hidden screens were the product, not a trick.",
  resolution: 'The developer wrote an appeal that walked the reviewer through every hidden screen, and the app was approved.',
  lesson:
    'If your app hides content by design, show the reviewer every hidden screen up front. Put the steps to reach each one, and any passcode or gesture needed, in the review notes, ideally with a short screen recording, so the reviewer does not discover them alone and read them as concealed features.',
}