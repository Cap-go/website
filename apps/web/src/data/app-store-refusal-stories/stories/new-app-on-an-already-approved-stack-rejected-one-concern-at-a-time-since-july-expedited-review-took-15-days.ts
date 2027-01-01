import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'new-app-on-an-already-approved-stack-rejected-one-concern-at-a-time-since-july-expedited-review-took-15-days',
  batchId: 'batch-64',
  sortOrder: 243,
  title:
    "A new app built on the same stack as the team's approved app was rejected one small concern at a time from July, and an expedited review took 15 days",
  guidelineLabel: 'Repeated rejections (guideline numbers not shared)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: 'A team with several apps already on the App Store built a new app on the same technical stack as one of its live, approved apps. From July on, the build was rejected many times. Each rejection raised only one small concern, so every fix led to another review and another single request, even though the same stack was already approved. One revision was sent with an expedited review request, and that review still took 15 days.',
  resolution: 'At the end of December the new app was still not approved, and the team asked Apple publicly what was going on.',
  lesson:
    'Approval of one app does not carry over to another, even when they share code. When rejections arrive one issue at a time, ask App Review in the rejection thread to list every remaining issue at once, mention the approved app that uses the same stack, and request a call instead of resubmitting after each single fix.',
}