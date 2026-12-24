import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'four-updates-identical-description-format-three-approved-one-rejected-after-100-versions',
  batchId: 'batch-59',
  sortOrder: 226,
  title:
    'Four updates with the same description format: three approved, one rejected over wording that passed 100 prior versions',
  guidelineLabel: 'Guideline not stated (App Store metadata and paid feature disclosure)',
  tags: ['metadata'],
  platform: 'iOS',
  body: 'An iOS fitness app developer submitted updates for four apps on the same day, each using the same App Store description template: a summary of features followed by subscription details and privacy and terms links. Three of the updates were approved. The fourth was rejected with a notice stating that paid content or features were not clearly identified as requiring purchase, even though that exact description structure had passed App Review across roughly 100 previous version updates.',
  resolution:
    'Pending at time of report. The developer tweaked the description wording to clarify which features require a paid subscription and resubmitted.',
  lesson:
    'Passing App Review on earlier versions does not guarantee the same store description will pass the next reviewer. Label paid and subscription-only features explicitly right where those features are described instead of relying on a separate subscription block at the bottom.',
}