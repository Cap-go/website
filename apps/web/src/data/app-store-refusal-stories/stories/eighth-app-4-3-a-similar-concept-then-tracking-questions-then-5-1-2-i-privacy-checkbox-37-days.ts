import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'eighth-app-4-3-a-similar-concept-then-tracking-questions-then-5-1-2-i-privacy-checkbox-37-days',
  batchId: 'batch-63',
  sortOrder: 238,
  title:
    "A developer's eighth app took 37 days from a 4.3(a) spam rejection to launch, and the last blocker was one privacy checkbox",
  guidelineLabel: 'Guideline 4.3(a) Design, Spam, then Guideline 5.1.2(i) Privacy',
  tags: ['4-3', '5-1-2', 'endless-review'],
  platform: 'iOS',
  body: "A developer's eighth app was rejected on November 9 under 4.3(a), Design, Spam, for a similar concept. They replied to App Review. Apple then asked about App Tracking Transparency, which the app does not use, and asked for demo data the reviewer could use. The developer added sample data and resubmitted. After 9 days in the queue they pulled the submission and sent a new build, which was followed by 14 more days of silence.",
  resolution:
    'The verdict came on December 4, under 5.1.2(i). In the App Privacy answers, the developer had marked advertising data as used for tracking. No new build was needed. They unticked that box and resubmitted, and the app went live 12 days later, on December 16, 37 days after the first rejection.',
  lesson:
    'When App Review asks about tracking you do not do, check your App Privacy answers first, because one wrong checkbox there can hold up an app. In this case, the developer corrected that answer without a new build. Including demo data in the first submission may help avoid a question about it.',
}
