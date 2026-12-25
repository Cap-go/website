import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'crm-app-rejected-three-times-in-two-days-screen-recording-subscriptions-sign-in-with-apple-name',
  batchId: 'batch-60',
  sortOrder: 229,
  title:
    'A CRM app was rejected three times in two days, ending with asking for a name Sign in with Apple had already provided',
  guidelineLabel: 'Guideline not stated (review info, subscriptions, and Sign in with Apple)',
  tags: ['login', '2-1'],
  platform: 'iOS',
  body: 'A team building an iOS CRM app hit three App Review rejections over two days. On the first submission, reviewers requested more information and a screen recording. On the second submission, the reviewer could not find the in-app subscriptions. On the third submission, Apple rejected the app because onboarding asked users to type their name right after Sign in with Apple had already supplied it.',
  resolution:
    'The team noted that the third rejection was fair once they saw the duplicate name prompt after Sign in with Apple. The final approval outcome was not shared at the time of posting.',
  lesson:
    'Use the name and email returned by Sign in with Apple instead of asking users to enter them again during onboarding. Include clear review notes and a short screen recording pointing directly to your subscription screen so reviewers do not stall on earlier steps.',
}