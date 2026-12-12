import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'company-enrollment-in-review-three-weeks-three-support-emails-no-reply',
  batchId: 'batch-48',
  sortOrder: 193,
  title: 'A company enrollment sat in review for more than three weeks while three emails to Developer Support went unanswered',
  guidelineLabel: 'Apple Developer Program enrollment (not an App Review guideline)',
  tags: ['endless-review', 'enrollment-account'],
  platform: 'Apple Developer Program',
  body: 'A company that wanted to ship its product on iPhone started an organization enrollment in the Apple Developer Program in late November. More than three weeks later the status still said in review. The team emailed Developer Support three times in early December and did not get a single reply. Google had verified the same company and answered within a day. On the Apple Developer Forums the team found many other developers posting about stuck enrollments, and most of those threads got either a template reply saying account matters cannot be handled there, or no reply at all.',
  resolution:
    'Still unresolved at time of posting. The team went public with its open case, asking Apple to answer enrollment cases within 48 hours and to give a real status instead of templates.',
  lesson:
    'An organization enrollment can stall for weeks with no feedback, and the forums cannot act on account specific cases. Start enrollment well before you need it, keep the case number and every email together, and plan launches so they do not depend on enrollment finishing by a fixed date.',
}