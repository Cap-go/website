import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'app-update-rejected-for-hiding-features-when-reviewer-phone-had-no-large-videos-for-new-screen',
  batchId: 'batch-60',
  sortOrder: 230,
  title:
    "An iOS update was rejected for hiding features because the new largest-videos screen looked empty on the reviewer's phone",
  guidelineLabel: 'Guideline not stated (alleged hidden features during review)',
  tags: ['2-3-1'],
  platform: 'iOS',
  body: "A developer submitted an iOS app update adding a new screen that lists the largest videos stored on the device. Apple rejected the update for allegedly hiding features during review. Nothing was hidden; the developer concluded the reviewer's test phone had no videos on it, which left the new screen appearing empty.",
  resolution:
    'The developer updated the screen to handle the empty state, resubmitted the build, and was waiting for the next review decision at the time of posting.',
  lesson:
    'Reviewers often test on clean devices with empty photo and video libraries. Build a clear empty state for every feature that depends on local device files, and mention in the review notes how the screen behaves when no files exist on the device.',
}