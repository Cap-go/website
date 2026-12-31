import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'developer-account-suspended-two-months-false-location-and-crypto-flags-reinstatement-within-5-business-days',
  batchId: 'batch-51',
  sortOrder: 202,
  title:
    'A developer account was suspended for two months over false location and crypto trading flags, then Apple said it would be reinstated within 5 business days',
  guidelineLabel: 'Developer account suspension (guideline not shared)',
  tags: ['account-termination', 'enrollment-account'],
  platform: 'Apple Developer Program',
  body: 'A developer had their Apple Developer account suspended. Apple believed the developer lived in a country they did not live in, and that one of their apps enabled crypto trading. The developer said neither was true and thought it was most likely a false positive from automated checks. On the same day, they sent Apple supporting documents showing where they really lived, such as residency, housing, school and utility records. For two months nothing happened. The developer sent about a dozen follow-up emails and called Apple Support about as many times.',
  resolution:
    'After two months, Apple confirmed by email that the review was complete and the developer account would be reinstated within 5 business days.',
  lesson:
    'When an account is suspended over facts that are wrong, send documents that prove the facts right away and keep a record of every follow-up email and call. Expect the review to take weeks, and note that a reinstatement email can give a date rather than restore access immediately, so check the account status before planning a release.',
}