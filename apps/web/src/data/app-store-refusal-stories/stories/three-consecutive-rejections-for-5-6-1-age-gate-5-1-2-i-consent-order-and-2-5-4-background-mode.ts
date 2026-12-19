import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'three-consecutive-rejections-for-5-6-1-age-gate-5-1-2-i-consent-order-and-2-5-4-background-mode',
  batchId: 'batch-54',
  sortOrder: 212,
  title:
    'Three consecutive rejections on version 1.0.3 for a 5.6.1 age gate, 5.1.2(i) ATT vs UMP consent order, and 2.5.4 background mode',
  guidelineLabel: 'Guidelines 5.6.1, 5.1.2(i), and 2.5.4',
  tags: ['5-1-2', '5-6'],
  platform: 'iOS',
  body: 'An indie developer submitted version 1.0.3 of an iOS app and hit three separate rejections in a row: Guideline 5.6.1 over a card and age gate issue, Guideline 5.1.2(i) over the order between the App Tracking Transparency prompt and the consent platform prompt, and Guideline 2.5.4 over an unsupported or unnecessary background mode.',
  resolution:
    'The developer resolved all three items, replied in the Resolution Center to explain each change, and resubmitted version 1.0.3, which remained in review.',
  lesson:
    'Multi-guideline rejections often reflect separate checklist items rather than one root cause, especially around consent prompt ordering (ATT versus UMP) and background mode entitlements. Audit every capability and consent sequence before submitting so you do not spend three review cycles fixing them one at a time.',
}