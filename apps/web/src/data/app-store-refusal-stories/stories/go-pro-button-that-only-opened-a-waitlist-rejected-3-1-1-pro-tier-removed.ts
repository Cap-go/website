import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'go-pro-button-that-only-opened-a-waitlist-rejected-3-1-1-pro-tier-removed',
  batchId: 'batch-63',
  sortOrder: 240,
  title:
    'A Go Pro button that only opened a waitlist got an iPhone app rejected under 3.1.1, so the developer removed the Pro tier and its free limit',
  guidelineLabel: 'Guideline 3.1.1 Business, Payments, In-App Purchase',
  tags: ['3-1-1'],
  platform: 'iOS',
  body: "A developer's iPhone app showed a Go Pro button, but Pro could not be bought yet, so the button only opened a waitlist. Apple rejected the app under Guideline 3.1.1, the In-App Purchase rule.",
  resolution:
    'The developer took Pro out of the app until it can actually be sold, and dropped the free tier\'s 25 item limit, so every user now gets unlimited storage. Whether the next submission was approved had not been shared at time of posting.',
  lesson:
    'Do not ship an upgrade button for a paid tier you cannot sell through In-App Purchase yet, even if it only leads to a waitlist. Leave the paid tier out of the build until its purchase works, and plan for what happens to the free limits it was meant to unlock.',
}