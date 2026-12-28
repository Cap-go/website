import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'studio-consent-form-app-rejected-twice-automated-terms-link-check-then-2-3-7-prices-in-screenshots',
  batchId: 'batch-61',
  sortOrder: 233,
  title:
    'A studio consent-form app was rejected twice before launch, first by an automated Terms link check and then under Guideline 2.3.7 for prices in screenshots',
  guidelineLabel: 'Guideline 2.3.7 Performance, Accurate Metadata (plus automated Terms link check)',
  tags: ['2-3-7', 'metadata'],
  platform: 'iOS',
  body: "A solo developer's fifth iOS app, a consent-form tool for studios, ran into two rejections before reaching the App Store. First, on September 28, an automated check flagged the link to the app's Terms. A week later, on October 5, App Review rejected the submission again under Guideline 2.3.7 because the App Store screenshots displayed prices.",
  resolution:
    'The developer removed the prices from the screenshots the same day, resubmitted the app, and it went live on the App Store two days later on October 7.',
  lesson:
    'Verify both legal links and store screenshots before submitting. Automated checks can stop a build over a Terms link, and Guideline 2.3.7 catches pricing text baked into screenshots that may not match localized storefront pricing. Keep prices out of screenshots and confirm every policy URL loads cleanly.',
}