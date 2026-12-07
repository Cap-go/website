import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'localized-screenshot-said-gratis-update-rejected-2-3-7',
  batchId: 'batch-43',
  sortOrder: 178,
  title: 'An update was rejected under 2.3.7 because one localized screenshot said free in another language',
  guidelineLabel: 'Guideline 2.3.7 Accurate Metadata',
  tags: ['2-3-7', 'metadata'],
  platform: 'iOS',
  body: "A developer's app update was rejected because of a single word on a screenshot. One of the localized screenshots used the word gratis, which means free in several languages. App Review cited Guideline 2.3.7, which does not allow screenshots to reference price, and a word meaning free counts as a price reference in any language. Another developer added in the replies that the same check applies to the subtitle, keywords and app preview text in each locale, not only to screenshots.",
  resolution: 'Not shared beyond the rejection. The developer now checks every localized screenshot set for words that mean free before submitting.',
  lesson:
    'Metadata review reads every locale, not only the main language. Before you submit, search your screenshots, subtitle, keywords and preview text in every language for words that mean free or name a price, and keep pricing out of the images entirely.',
}
