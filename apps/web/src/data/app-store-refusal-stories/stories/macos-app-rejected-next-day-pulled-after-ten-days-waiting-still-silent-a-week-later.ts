import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'macos-app-rejected-next-day-pulled-after-ten-days-waiting-still-silent-a-week-later',
  batchId: 'batch-61',
  sortOrder: 231,
  title:
    'A Mac App Store submission was rejected the next day, waited ten days after resubmission, was pulled and resubmitted, and stayed silent another week',
  guidelineLabel: 'Guideline not stated (Mac App Store review delay)',
  tags: ['endless-review'],
  platform: 'macOS',
  body: 'A veteran developer with nearly 20 years on Apple platforms submitted an app to the Mac App Store on December 6. Apple moved it to In Review the same day and rejected it on December 7. The developer addressed the rejection and resubmitted on December 7. After ten days stuck in Waiting for Review with no movement, on December 17 the developer self-rejected the submission and resubmitted it, a tactic that had unstuck reviews for them in the past. Another week passed with the app still sitting in Waiting for Review and complete silence from App Review, 18 days after the initial submission.',
  resolution:
    'At the time of posting, the Mac App Store submission was still in Waiting for Review with no response from App Review.',
  lesson:
    'Pulling and resubmitting a stalled build can sometimes break a queue freeze, though it is not guaranteed and can reset your place in line, especially during holiday periods. Leave extra review buffer for Mac App Store releases and avoid committing to a fixed launch date while a resubmission is still queued.',
}