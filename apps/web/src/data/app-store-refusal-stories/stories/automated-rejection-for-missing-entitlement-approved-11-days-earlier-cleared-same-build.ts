import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'automated-rejection-for-missing-entitlement-approved-11-days-earlier-cleared-same-build',
  batchId: 'batch-59',
  sortOrder: 225,
  title:
    'Automated check rejected a build for a missing entitlement Apple approved 11 days earlier, then the exact same build cleared',
  guidelineLabel: 'Guideline not stated (entitlement check)',
  tags: ['2-1'],
  platform: 'iOS',
  body: 'An indie iOS developer submitted a build and received an automated rejection stating that a required entitlement was missing. Apple had already approved that entitlement 11 days earlier, it was enabled on all four App IDs, and TestFlight Build Metadata confirmed it was present in the signed upload. Instead of changing code or uploading a new binary, the developer replied to App Review with the approval date, the four App IDs, and confirmation that the signed build included the entitlement, then resubmitted the exact same build.',
  resolution:
    'Resolved in 2 days without a new build. After the developer replied with the facts and resubmitted the same binary, the submission moved to a human reviewer and cleared.',
  lesson:
    'Before rebuilding after an automated entitlement rejection, inspect Build Metadata in TestFlight to verify what Apple actually received. When the signed upload already contains the approved entitlement, reply with the approval date and evidence and resubmit the same build rather than adding unnecessary code changes.',
}