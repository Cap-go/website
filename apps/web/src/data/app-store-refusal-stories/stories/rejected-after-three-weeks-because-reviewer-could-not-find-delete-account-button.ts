import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'rejected-after-three-weeks-because-reviewer-could-not-find-delete-account-button',
  batchId: 'batch-50',
  sortOrder: 199,
  title: 'After three weeks of waiting, an app was rejected because the reviewer could not find the delete account button',
  guidelineLabel: 'Account deletion requirement (guideline number not shared)',
  tags: ['5-1-1', 'endless-review'],
  platform: 'iOS',
  body: "A developer waited three weeks for a review, and the app was then rejected because the reviewer could not find the delete account button. The button was on the app's main settings page, at the bottom, where many apps put it.",
  resolution:
    'At time of posting the developer expected another long wait before anyone would look at the app again. No final outcome was shared.',
  lesson:
    'Even a standard placement can be missed during review. Say exactly where account deletion lives in the App Review notes, with the screen name and how to reach it, and consider attaching a short screen recording, so the reviewer does not have to hunt for it and you do not lose another review cycle.',
}