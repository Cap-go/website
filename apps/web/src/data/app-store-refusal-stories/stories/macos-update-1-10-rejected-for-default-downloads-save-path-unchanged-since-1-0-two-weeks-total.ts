import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'macos-update-1-10-rejected-for-default-downloads-save-path-unchanged-since-1-0-two-weeks-total',
  batchId: 'batch-59',
  sortOrder: 227,
  title:
    'macOS update 1.10 rejected after a week for saving to Downloads by default, behavior unchanged since 1.0',
  guidelineLabel: 'Guideline not stated (default file save path)',
  tags: ['2-4-5', 'endless-review'],
  platform: 'macOS',
  body: 'A macOS screenshot utility developer saw version 1.9 approved in a single day, then waited a full week in December App Review for version 1.10 only to receive a rejection. App Review flagged the app for saving files to the Downloads folder by default, a behavior that had been unchanged since version 1.0. The developer updated the app in about an hour so users choose their save folder on first save, then resubmitted and waited another 7 days in the holiday review queue.',
  resolution:
    'Resolved in about 2 weeks total (7 days to rejection, 1 hour to fix, and 7 more days in December review). Version 1.10 shipped after switching to user-selected folder choice on first save.',
  lesson:
    'Default file paths and sandbox permissions that passed in earlier versions can still be flagged on a routine update. Prompt users to pick a destination folder on first save, and budget extra review buffer during December.',
}