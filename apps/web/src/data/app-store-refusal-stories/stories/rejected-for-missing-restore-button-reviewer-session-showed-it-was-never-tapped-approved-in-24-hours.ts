import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'rejected-for-missing-restore-button-reviewer-session-showed-it-was-never-tapped-approved-in-24-hours',
  batchId: 'batch-63',
  sortOrder: 239,
  title:
    'An app was rejected for a missing restore button, then approved within 24 hours once the developer showed the reviewer never tapped the one on the page',
  guidelineLabel: 'Missing restore purchases button (guideline number not shared)',
  tags: ['metadata'],
  platform: 'iOS',
  body: "A developer's app was rejected because App Review said it had no restore button for purchases. The button was on the page. The developer looked up the review session in the session replay of their analytics tool and saw that the reviewer never tapped it.",
  resolution:
    'The developer told App Review that the session recording showed the reviewer had not performed the action. The app was approved within 24 hours.',
  lesson:
    'A rejection for something already in the app often means the reviewer did not find it. Reply with specific evidence of where the control is instead of changing the app. Keep the restore button easy to spot on the screen where purchases happen, and say where it is in the review notes.',
}