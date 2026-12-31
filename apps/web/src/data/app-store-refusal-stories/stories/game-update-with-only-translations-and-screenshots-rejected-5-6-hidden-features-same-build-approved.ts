import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'game-update-with-only-translations-and-screenshots-rejected-5-6-hidden-features-same-build-approved',
  batchId: 'batch-41',
  sortOrder: 174,
  title:
    'A game update with only new translations and screenshots was rejected under 5.6 for hidden features, and the same build passed after one reply',
  guidelineLabel: 'Guideline 5.6 Developer Code of Conduct',
  tags: ['5-6'],
  platform: 'iOS',
  body: 'A developer submitted an update to a game that had no code changes at all. The same code had been approved six days earlier, and the update only added translations and new screenshots. App Review rejected it under Guideline 5.6, saying it had found a pattern of unusual behavior commonly associated with fraud, and that the app appeared to contain features intentionally hidden during review. The message did not say which feature.',
  resolution:
    'Instead of changing code and resubmitting, the developer replied to App Review, listed exactly what had changed and asked which screen was the problem. The same build was approved within a day.',
  lesson:
    'A 5.6 hidden features message may come from a reviewer seeing something in new screenshots that they cannot reach in the build. When an update is only metadata, say so in the review notes and explain where any locked or paid content lives. If you are rejected anyway, reply and ask for the exact screen before you touch the code.',
}