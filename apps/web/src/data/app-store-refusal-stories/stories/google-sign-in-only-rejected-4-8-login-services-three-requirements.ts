import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'google-sign-in-only-rejected-4-8-login-services-three-requirements',
  batchId: 'batch-40',
  sortOrder: 170,
  title:
    'An app with Google as its only sign in option was rejected under 4.8, with three requirements listed instead of a plain answer',
  guidelineLabel: 'Guideline 4.8 Login Services',
  tags: ['login'],
  platform: 'iOS',
  body: "A developer's app offered Google as its only way to sign in. App Review rejected it under Guideline 4.8, Login Services. The message said the app used a third party login without an equivalent option that limits data collection to name and email, lets users keep their email address private, and does not collect app interactions for advertising without consent. It asked the developer to add such a login, or to reply explaining which existing login already meets all three points, and noted that Sign in with Apple meets them. The developer felt Apple could simply have said to add Sign in with Apple.",
  resolution:
    'Not shared at time of posting. Other developers replying pointed to adding Sign in with Apple next to Google as the usual fix.',
  lesson:
    'If you offer Google or another third party login, plan for a privacy focused equivalent from day one, and Sign in with Apple is the simplest way to meet 4.8. Save the user\'s name on the first Apple sign in, since it is only sent once, and if users can delete their account, revoke their Apple token as part of that.',
}