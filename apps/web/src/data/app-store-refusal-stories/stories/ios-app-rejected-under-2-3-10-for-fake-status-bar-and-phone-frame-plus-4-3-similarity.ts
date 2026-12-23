import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'ios-app-rejected-under-2-3-10-for-fake-status-bar-and-phone-frame-plus-4-3-similarity',
  batchId: 'batch-57',
  sortOrder: 221,
  title:
    'iOS app rejected under 2.3.10 for fake status bars and phone frames in screenshots alongside a 4.3 similarity flag',
  guidelineLabel: 'Guideline 2.3.10 Accurate Metadata & 4.3 Spam',
  tags: ['2-3-10', '4-3'],
  platform: 'iOS',
  body: 'An iOS developer had an app submission rejected on two fronts at once. Under Guideline 2.3.10, App Review flagged the store screenshots for using a fake status bar and synthetic phone frame instead of authentic device captures. Under Guideline 4.3, the reviewer also flagged the app as too similar to other apps already on the App Store.',
  resolution:
    'The developer replaced the framed mockups with real iPhone screenshots, added native iPhone features in a new build, and resubmitted the same day. The updated build entered review.',
  lesson:
    'Stylized mockup frames with drawn status bars can trigger a 2.3.10 rejection at the same time a thin feature set draws a 4.3 flag. Capture App Store screenshots directly from real iOS devices and make sure the build ships genuine native iOS functionality before submitting.',
}