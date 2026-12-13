import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'subscription-rejected-2-1-b-sandbox-account-temporarily-unavailable-18-days-in-review',
  batchId: 'batch-49',
  sortOrder: 194,
  title:
    "A subscription app was rejected after 11 days because the reviewer's own sandbox account said it was temporarily unavailable",
  guidelineLabel: 'Guideline 2.1(b) Performance, App Completeness',
  tags: ['2-1', 'endless-review'],
  platform: 'iOS',
  body: "A developer submitted an app with a subscription and waited 11 days for a decision. The app was then rejected under Guideline 2.1(b), App Completeness. The rejection said the In-App Purchase products showed a bug, because an error message appeared when the reviewer tapped them on an iPad Air. The error came from the reviewer's own sandbox account, which reported that the account was temporarily unavailable and to try again later, so the purchase never reached the app's own code.",
  resolution:
    'The developer explained in App Store Connect that the message came from the sandbox account and not from the app, and resubmitted on December 8. At time of posting the app had spent 18 days in review in total and was waiting for another decision.',
  lesson:
    'A sandbox outage on the reviewer\'s side can still be filed as an app bug. Reply with a short explanation, a screen recording of a successful sandbox purchase on an iPad, and a note that the error text comes from the App Store sandbox. Make the paywall show a clear message with a retry option when the store returns an error, so a reviewer sees graceful handling rather than a dead end, and leave extra time before any launch date.',
}