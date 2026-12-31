import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'macos-tv-remote-update-rejected-4-1-a-and-5-2-1-brand-trademarks-with-extended-review-warning',
  batchId: 'batch-57',
  sortOrder: 219,
  title:
    'macOS TV remote app update rejected after seven days under 4.1(a) and 5.2.1 over brand trademarks in screenshots, with an Extended Review warning',
  guidelineLabel: 'Guideline 4.1(a) Copycats & 5.2.1 Intellectual Property',
  tags: ['metadata'],
  platform: 'macOS',
  body: 'A developer submitted an update to an existing macOS television remote app. After seven days waiting, App Review rejected the update on a MacBook Air under two guidelines at once. Under Guideline 4.1(a) (Design - Copycats), the reviewer flagged references to multiple brand trademarks inside the App Store screenshots as creating a misleading association with other brands. Under Guideline 5.2.1 (Legal - Intellectual Property), the reviewer cited advertising or including features to control external hardware from multiple brands without written authorization. The rejection also carried an Extended Review warning stating that repeated submissions with these issues risk extended wait times and removal from the Apple Developer Program.',
  resolution:
    'The developer replied in App Store Connect pointing out that multiple Top Charts television remote apps display hardware brand names in their screenshots to indicate compatibility, citing Apple\'s own third-party trademark guidance for compatibility statements, and asking for consistent enforcement across the store. The review thread is awaiting Apple\'s reply.',
  lesson:
    'Seeing Top Charts competitors show third-party hardware names or logos in screenshots does not protect your own updates. Keep brand trademarks out of App Store screenshots unless you have written authorization ready to attach in App Review Information.',
}