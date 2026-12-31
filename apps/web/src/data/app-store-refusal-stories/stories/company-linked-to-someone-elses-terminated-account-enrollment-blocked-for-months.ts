import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'company-linked-to-someone-elses-terminated-account-enrollment-blocked-for-months',
  batchId: 'batch-43',
  sortOrder: 177,
  title: 'A company could not join the Apple Developer Program for months because it was linked to a terminated account it had nothing to do with',
  guidelineLabel: 'Apple Developer Program enrollment',
  tags: ['enrollment-account'],
  platform: 'Apple Developer Program',
  body: 'A founder who had spent years building a product tried to open an Apple Developer account for the company. Enrollment was refused because the company supposedly already had a terminated account, and that account could not be reopened. The founder had never been part of that account. Somehow the company had been tied to another developer account with no connection to them, and the founder never learned how the link happened. Without an account, nobody could install the product on an Apple device, and the founder thought the project was over.',
  resolution:
    'Resolved after months of patient back and forth with Apple support. The account was opened and the first test build installed on a device with no security warnings.',
  lesson:
    'An enrollment refusal that mentions a terminated account is not always about you. Keep your company records, D-U-N-S details and every support case number together, explain clearly that you have no tie to the old account, and keep the same support thread going. It can be fixed, but it takes time, so start enrollment long before you need to ship.',
}
