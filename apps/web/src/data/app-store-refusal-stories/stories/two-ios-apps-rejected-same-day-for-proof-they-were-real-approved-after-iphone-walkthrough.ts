import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'two-ios-apps-rejected-same-day-for-proof-they-were-real-approved-after-iphone-walkthrough',
  batchId: 'batch-57',
  sortOrder: 220,
  title:
    'Two iOS apps rejected on the same day with no bugs cited; both approved after sending a real-iPhone walkthrough and full feature documentation',
  guidelineLabel: 'Guideline 2.1 App Completeness (proof of real functionality; guideline number not stated)',
  tags: ['2-1'],
  platform: 'iOS',
  body: 'An iOS developer had two separate apps rejected on the same day even though neither build had a bug or crash reported. App Review instead asked for proof that the apps were real, working products rather than incomplete or placeholder submissions.',
  resolution:
    'Both apps were approved after the developer submitted a five-part verification package for each: a screen recording captured on a physical iPhone starting from app launch, a plain explanation of who the app is for and why it exists, step-by-step paths to reach every feature, a list of every outside service the app uses, and notes on anything that changes by country.',
  lesson:
    'A bug-free build can still be rejected if App Review cannot quickly verify that the app is real and complete. Attach a physical-device walkthrough video starting at launch along with clear notes on target users, navigation, external services, and regional behavior before submitting.',
}