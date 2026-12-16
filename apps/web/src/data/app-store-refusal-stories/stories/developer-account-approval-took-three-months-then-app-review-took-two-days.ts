import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'developer-account-approval-took-three-months-then-app-review-took-two-days',
  batchId: 'batch-51',
  sortOrder: 203,
  title: 'Apple took three months to approve a developer account, then the app itself was approved in two days',
  guidelineLabel: 'Developer Program enrollment delay (no guideline cited)',
  tags: ['enrollment-account'],
  platform: 'Apple Developer Program',
  body: 'A small team said it took Apple three months to approve their developer account, not their app. Once the account was approved and they could finally submit, App Review took two days.',
  resolution: 'The app is now on the App Store.',
  lesson:
    'Getting a developer account approved can take much longer than the app review itself. Start enrollment early, well before any planned launch date, because the app cannot be submitted until the account is approved.',
}