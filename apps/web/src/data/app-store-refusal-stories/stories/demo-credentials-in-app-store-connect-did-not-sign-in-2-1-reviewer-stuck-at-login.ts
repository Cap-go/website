import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'demo-credentials-in-app-store-connect-did-not-sign-in-2-1-reviewer-stuck-at-login',
  batchId: 'batch-44',
  sortOrder: 182,
  title: 'The reviewer never got past the login screen because the demo account saved in App Store Connect did not work',
  guidelineLabel: 'Guideline 2.1 App Completeness',
  tags: ['2-1', 'login'],
  platform: 'iOS',
  body: "A founder's first version was rejected under Guideline 2.1 because the demo credentials stored in App Store Connect did not sign in. The reviewer could not get past the login screen, so the app itself was never reviewed, and resubmitting stayed blocked until the problem was fixed. A few days earlier Google Play had rejected the Android version over the same unsettled login question. The app also offered two different ways in, which made the demo account entry contradictory.",
  resolution:
    'Not resubmitted at time of posting. The founder decided to keep a single sign in method on both stores, removed the email and password demo entry, and started testing the login personally before the next submission.',
  lesson:
    'A reviewer who cannot sign in can only judge your login screen. Before every submission, log in with the exact demo account you saved in App Store Connect on a fresh install, keep that account from expiring or changing, and remove login paths you do not need. If you rely on a third party sign in, read guideline 4.8 first so the fix does not create a new rejection.',
}