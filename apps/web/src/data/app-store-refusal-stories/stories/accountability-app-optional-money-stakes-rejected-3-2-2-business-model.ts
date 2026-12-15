import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'accountability-app-optional-money-stakes-rejected-3-2-2-business-model',
  batchId: 'batch-50',
  sortOrder: 198,
  title:
    'An accountability app was rejected under 3.2.2 because users could put money on their own goals, even though the stakes were optional',
  guidelineLabel: 'Guideline 3.2.2 Unacceptable Business Models',
  tags: ['3-2-2'],
  platform: 'iOS',
  body: 'A developer built an iOS accountability app with tasks, streaks, an AI coach and optional money stakes, where users can put money on reaching their own goals. Version 1.0 was rejected under Guideline 3.2.2, shown in App Store Connect as Other Business Model Issues, Unacceptable. The developer said the stakes were off by default, never charged automatically and came with unlimited passes, and that they had expected this rejection might happen.',
  resolution:
    'At time of posting the version was still rejected, and the developer described it as only the first round with App Review. No final outcome was shared.',
  lesson:
    'Any feature where money moves based on whether a user meets a goal can be read as an unacceptable business model, even when it is optional and off by default. Consider shipping the core app without the stakes feature first, then raising the feature with App Review separately, so one contested feature does not block the whole launch.',
}