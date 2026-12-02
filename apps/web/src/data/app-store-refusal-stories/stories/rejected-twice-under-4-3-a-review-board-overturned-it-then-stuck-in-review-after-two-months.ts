import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'rejected-twice-under-4-3-a-review-board-overturned-it-then-stuck-in-review-after-two-months',
  batchId: 'batch-38',
  sortOrder: 163,
  title: 'An app was rejected twice under 4.3(a) spam, the App Review Board said that was wrong, and two months later it is still sitting in review',
  guidelineLabel: 'Guideline 4.3(a) Spam',
  tags: ['4-3', 'endless-review'],
  platform: 'iOS',
  body: 'A developer had an app rejected under Guideline 4.3(a), spam, and then rejected a second time for the same reason. They appealed to the App Review Board. The board decided the 4.3(a) rejection was wrong and sent the app back to the review team to continue the review. By then the back and forth had already cost about two months, and after the board\'s decision the app went back into In Review and stayed there.',
  resolution:
    'Still in review at time of posting. Another developer suggested adding a note in the same App Review thread that quotes the board\'s decision, so whoever picks the build up sees that 4.3(a) was already cleared, and asking for an expedited review that mentions the appeal.',
  lesson:
    'Winning an appeal does not mean the next reviewer knows you won it. Put the board\'s decision in writing where the reviewer will see it, in the review notes and in the App Review thread, and ask for an expedited review that points to the appeal instead of waiting quietly.',
}