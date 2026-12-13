import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'enrollment-rejected-final-decision-no-reason-reapplied-different-apple-account-approved-in-a-day',
  batchId: 'batch-48',
  sortOrder: 192,
  title:
    'An enrollment was rejected as a final decision with no reason given, then a new application from a different Apple Account was approved in a day',
  guidelineLabel: 'Apple Developer Program enrollment (not an App Review guideline)',
  tags: ['enrollment-account'],
  platform: 'Apple Developer Program',
  body: 'A developer getting ready to publish a first app spent about two weeks on an Apple Developer Program enrollment, trading emails with Apple and making two calls to support. The enrollment was then rejected and described as a final decision, with no reason given.',
  resolution:
    'The developer applied again with a different Apple Account and the same identity details, and that application was approved within a day. They moved on to preparing the first app for the App Store.',
  lesson:
    'An enrollment refusal can arrive with no explanation at all, even after weeks of back and forth. A fresh application went through quickly in this case, but there is no guarantee that works. Keep your identity details accurate and consistent, keep a record of every support exchange, and leave weeks of buffer for enrollment before any launch date.',
}