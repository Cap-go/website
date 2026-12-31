import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'individual-to-llc-account-conversion-agreements-stuck-pending-new-legal-entity-testflight-blocked',
  batchId: 'batch-52',
  sortOrder: 206,
  title:
    'Converting an individual developer account to an LLC left the agreements stuck as pending, blocking TestFlight uploads and every submission',
  guidelineLabel: 'Apple Developer Program account change',
  tags: ['enrollment-account', 'endless-review'],
  platform: 'Apple Developer Program',
  body: 'A developer building their first iOS app was converting their individual Apple Developer account into an LLC. During the conversion, the Free Apps and Paid Apps agreements showed a status of Pending (New Legal Entity) with no way to sign them. Unsigned agreements blocked TestFlight uploads and any App Store submission. Apple Developer Support took about six days between replies, and the reply that came back was a generic template pointing to the same page that was stuck.',
  resolution:
    'Still unresolved at time of posting. The developer was asking other iOS developers publicly for a faster way to get it unstuck.',
  lesson:
    'An account type change can freeze your agreements, and without signed agreements nothing ships, not even to TestFlight. If you plan to move to an LLC or company account, do it well before beta testing or launch, and keep every follow up in the same support case.',
}