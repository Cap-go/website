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
  body: 'A developer had already won an escalation with the App Review Board over a Guideline 1.1 Objectionable Content rejection. When they submitted a new version that did not change anything in the metadata, it was rejected again under 1.1 for the same reason. The developer also said it seemed to take at least 24 hours to get a response, no matter how fast they replied.',
  resolution:
    'The developer replied by pointing to the earlier decision and the unchanged metadata, and left a phone number, as had worked the first time. The developer also said that asking for a call in a reply had helped last time, and was waiting to see what happened after the New Year.',
  lesson:
    'A reviewer may not see or refer to an earlier App Review Board decision. Keep the date and wording of that decision, quote it in your reply to any repeat rejection, state that the metadata did not change, and ask for a call. If the rejection stands, appeal again and reference the earlier ruling.',
}
