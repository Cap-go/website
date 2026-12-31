import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'mac-app-month-of-back-and-forth-then-5-6-hidden-features-over-leftover-template-code',
  batchId: 'batch-39',
  sortOrder: 167,
  title:
    'After almost a month of back and forth, a Mac app was flagged under 5.6 for hidden features, apparently because of leftover code from another version',
  guidelineLabel: 'Guideline 5.6 Developer Code of Conduct',
  tags: ['5-6'],
  platform: 'macOS',
  body: 'A developer spent weeks building a macOS app and then almost a month going back and forth with App Review. The latest message came under Guideline 5.6, Developer Code of Conduct. Apple said the app showed a pattern of unusual behavior commonly associated with fraudulent activity, and that it contained features that appeared to have been intentionally hidden during review. The developer had also built a separate version with features that used less sandboxing, meant for distribution on the web. In an earlier submission, some template code from those features was still in the project. They removed it for the next submission and got the same rejection anyway.',
  resolution: 'Still open at time of posting. The developer asked App Review for a phone call.',
  lesson:
    'If you ship a store build and a separate build for outside the store, keep them as separate targets, and make sure the store binary contains no code, flags or screens from the other one, even unused. Once a 5.6 hidden features flag is on an app, cleaning up quietly may not be enough. Explain exactly what changed in the review notes and ask for a call.',
}