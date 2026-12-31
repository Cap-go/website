import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'live-app-with-eight-approved-updates-rejected-under-4-3-a-on-minor-bug-fix',
  batchId: 'batch-58',
  sortOrder: 224,
  title: 'Live app with eight approved updates rejected under Guideline 4.3(a) on a minor bug-fix release',
  guidelineLabel: 'Guideline 4.3(a) Design (Spam)',
  tags: ['4-3'],
  platform: 'iOS',
  body: 'An iOS app that had been live for over a month with eight previously approved updates had its ninth submission, a minor bug fix with no UI or feature changes, rejected under Guideline 4.3(a) (Spam). The developer noted the app was not built from an app template and showed strong conversion and retention, yet multiple rounds of clarification with App Review produced a repeat 4.3 refusal advising them to reconsider the app concept and incorporate different content and features.',
  resolution:
    'Pending appeal. After repeated back-and-forth with App Review did not reverse the rejection, the developer submitted an appeal to the App Review Board.',
  lesson:
    'Even an established app with a track record of approved updates can hit a fresh Guideline 4.3(a) review on a routine maintenance build. When replying or appealing, lead with concrete product differentiation and original implementation details rather than relying only on prior approvals.',
}