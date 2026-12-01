import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'mac-app-update-rejected-under-2-1-asking-for-a-new-full-walkthrough-video-for-bug-fixes',
  batchId: 'batch-37',
  sortOrder: 161,
  title:
    'A Mac app had to record a new full walkthrough video for a bug fix update, after it was already approved',
  guidelineLabel: 'Guideline 2.1',
  tags: ['2-1'],
  platform: 'macOS',
  body: 'An indie developer had already gotten a Mac app through review after several rounds. Earlier, they had tried to ship a change to the in-app purchase flow on Mac, but reviewers kept asking questions already answered in the review notes and did not watch the provided video, while another desktop store approved the same change in about six hours. The developer gave up on the change for Mac and kept a single purchase. They then submitted an update with a couple of bug fixes. App Review rejected it under Guideline 2.1 again and asked for a new video showing the entire app in use, even though the app had already been approved and the update only fixed bugs.',
  resolution:
    'The developer planned to keep one unlisted video of the full flow and put its link in the review notes of every new version, so it is there before anyone asks. They also said they would move their desktop apps toward direct distribution with Developer ID signing and notarization, which they already use for another app, because the Mac App Store was proving to be more hassle than the visibility was worth.',
  lesson:
    'Reviewers change between versions and often do not carry context from the last approval. Treat the review notes as if a stranger reads them every time: link a current walkthrough video, list what changed in this build, and say clearly that the main flow is unchanged since the last approved version.',
}