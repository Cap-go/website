import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'testflight-build-rejected-twice-missing-export-compliance-key-one-line-fix-two-days-lost',
  batchId: 'batch-46',
  sortOrder: 188,
  title: 'A TestFlight build was rejected twice over a missing export compliance key, a one line fix that cost two days',
  guidelineLabel: 'Export compliance (Info.plist)',
  tags: ['metadata'],
  platform: 'iOS',
  body: "A developer sent a build to TestFlight and had it rejected, then rejected again, because the export compliance information was missing from the app's Info.plist. The fix was a single line, the ITSAppUsesNonExemptEncryption key, and it took about five minutes to add once the cause was clear. Getting to that point took two days.",
  resolution: 'Fixed by adding the ITSAppUsesNonExemptEncryption key to Info.plist.',
  lesson:
    'Export compliance is easy to forget because it has nothing to do with what the app does. Declare ITSAppUsesNonExemptEncryption in Info.plist from the very first build, and keep a short pre-upload checklist of boring items like this, so a five minute fix never costs days.',
}
