import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'new-version-rejected-1-1-objectionable-content-after-app-review-board-had-cleared-it-metadata-unchanged',
  batchId: 'batch-64',
  sortOrder: 242,
  title:
    'A new version was rejected under 1.1 Objectionable Content for an issue the App Review Board had already cleared, with no change to the metadata',
  guidelineLabel: 'Guideline 1.1 Objectionable Content',
  tags: ['objectionable-content'],
  platform: 'iOS',
  body: 'A developer of a sexual wellness training app had already won an escalation with the App Review Board over a Guideline 1.1 Objectionable Content rejection. When they submitted a new version that did not change anything in the metadata, it was rejected again under 1.1 for the same reason. The developer also noticed that every reply in the review thread seemed to take at least 24 hours to get an answer, no matter how fast they responded.',
  resolution:
    'The first time, asking for a phone call in the reply to the rejection had helped. The developer replied the same way and left a phone number, and at time of posting was waiting for an answer after the New Year.',
  lesson:
    'An earlier App Review Board decision does not automatically follow your app, and a new reviewer may not see it. Keep the date and wording of that decision, quote it in your reply to any repeat rejection, state that the metadata did not change, and ask for a call. If the rejection stands, appeal again and reference the earlier ruling.',
}