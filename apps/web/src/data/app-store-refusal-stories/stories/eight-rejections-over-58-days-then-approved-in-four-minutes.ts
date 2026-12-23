import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'eight-rejections-over-58-days-then-approved-in-four-minutes',
  batchId: 'batch-58',
  sortOrder: 222,
  title:
    'Eight rejections over 58 days, then approved in four minutes after fixing Multiseat Purchases and citing training sources',
  guidelineLabel: 'Guideline 2.1 App Completeness and Guideline 3.1.2 Subscriptions (guideline numbers not stated in post)',
  tags: ['2-1', '3-1-2'],
  platform: 'iOS',
  body: 'An iOS developer had their app rejected eight times across 58 days before it went live. The rejections covered a requested full video walkthrough and app details, a button labeled "Enable camera" instead of "Continue", a discounted plan the reviewer could not locate, a confusing free-trial toggle, sample arm photos needed for testing, unclear "free scan" wording, subscription failures on the reviewer iPad across two submissions, and training advice without cited sources. The second subscription failure was the hardest to diagnose because purchases worked on every device the developer tested; the likely cause was Apple enabling "Multiseat Purchases" by default on new subscriptions while an older third-party subscription SDK in the app could not handle it.',
  resolution:
    'Approved and live after 58 days. The developer fixed each cited issue, updated the subscription handling, and added a "How it works" screen linking the studies behind the training plan while marking which rules were their own choices. The final review took four minutes.',
  lesson:
    'Verify default App Store Connect settings such as Multiseat Purchases against your subscription SDK version before submitting, and cite sources directly in the UI whenever your app offers health or training guidance.',
}