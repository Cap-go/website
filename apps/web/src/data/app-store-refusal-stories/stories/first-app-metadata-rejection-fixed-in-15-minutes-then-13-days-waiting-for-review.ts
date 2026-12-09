import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-app-metadata-rejection-fixed-in-15-minutes-then-13-days-waiting-for-review',
  batchId: 'batch-45',
  sortOrder: 185,
  title: 'A metadata rejection took 15 minutes to fix, then the first version sat in Waiting for Review for 13 days',
  guidelineLabel: 'Metadata rejection, then endless review',
  tags: ['endless-review', 'metadata'],
  platform: 'iOS',
  body: 'A solo developer submitted their first iOS app, a photo organizer that processes the photo library on device, in late November. Three days later it came back with a minor metadata rejection. The fix took about 15 minutes and the build was resubmitted the same day. After that, nothing: 13 days later version 1.0 was still showing Waiting for Review with no message from App Review. The developer guessed that an app scanning large photo libraries might be getting extra privacy scrutiny, but Apple gave no reason, and they started building a second app while waiting.',
  resolution:
    'Still in Waiting for Review after 13 days at time of posting. Other developers suggested a status inquiry through Contact Us in App Store Connect, an expedited review request, and checking the App Review messages for anything that did not trigger an email.',
  lesson:
    'A resubmission after a rejection can wait far longer than the first review, even when the fix was trivial. Once a submission has waited more than a week, ask App Review for a status through Contact Us or request an expedited review, and check the App Review messages in App Store Connect directly instead of relying on email notifications.',
}
