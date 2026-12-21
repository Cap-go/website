import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'macos-clipboard-app-approved-after-four-rejections-icloud-subtitle-downloads-folder-and-missing-accessibility-prompt',
  batchId: 'batch-55',
  sortOrder: 215,
  title:
    'macOS clipboard history app approved after four rejections covering an "iCloud" subtitle trademark, Downloads folder usage, and a missing Accessibility prompt on fresh install',
  guidelineLabel: 'Guideline 2.1 App Completeness / Metadata and Permissions',
  tags: ['metadata', '2-1'],
  platform: 'macOS',
  body: 'A solo developer submitted a macOS clipboard history app and went through four rejections before approval. Across the review rounds, App Review flagged the word "iCloud" in the app subtitle as an Apple trademark, asked why the app accessed the Downloads folder, and asked how the app triggers the macOS Accessibility permission prompt. When the developer tested a fresh install to answer the Accessibility question, triggering the paste action produced no permission prompt at all and the app did not appear in System Settings.',
  resolution:
    'After removing the Apple trademark from the subtitle, clarifying the folder usage, and fixing the missing Accessibility permission flow across four rejection rounds over roughly two weeks, the Mac app passed App Review and went live on the Mac App Store.',
  lesson:
    'Always test macOS permission flows on a clean install rather than a development machine that already granted access, and strip Apple product trademarks like "iCloud" from your subtitle before submitting.',
}