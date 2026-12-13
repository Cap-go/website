import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-app-three-rejections-in-three-days-preview-video-frame-same-plan-image-screen-time-button-label',
  batchId: 'batch-48',
  sortOrder: 191,
  title:
    'A first app was rejected three times in three days, and almost every fix was in App Store Connect, not in the code',
  guidelineLabel: 'Guidelines 2.5.1, 3.0, 2.3.4, 3.1.2, 2.3.2, 2.1 and 5.1.1(iv) across three rejections',
  tags: ['2-3-2', '5-1-1', '3-1-2', 'metadata'],
  platform: 'iOS',
  body: 'A first time solo developer submitted an app that helps people stop impulse spending and can use Screen Time to pause the shopping apps they choose. The first rejection came under 2.5.1 because an automated check did not see the Family Controls entitlement the developer already had, so they requested it again and it was approved instantly. The same message asked, under 3.0, whether a yearly plan priced at 149.99 USD was intentional, and the developer confirmed it was. The second rejection listed four issues: the App Preview video showed the app inside a device frame (2.3.4), the message Apple shows when someone cancels the subscription described what the free plan includes, and plans or prices are not allowed there (3.1.2), all seven subscription plans used the same promotional image (2.3.2), and the reviewer asked whether the app used Screen Time and where to find it (2.1). The third rejection repeated the shared plan image and added 5.1.1(iv), because a card shown before the Screen Time permission prompt had a Give access button instead of a neutral Continue or Next.',
  resolution:
    'For the first two rounds the developer did not touch the build. They answered in App Store Connect, deleted the preview video, rewrote the cancellation message and sent the same build again. Each round meant waiting a day or two for a review, then about 15 minutes of fixing. Because the plan images could not be edited while the version was in review, the third time they had to cancel the submission, delete all seven images, remove the card so the system prompt appears directly, and upload a new build, explaining the changes in the review notes of the new submission since the cancelled one could no longer be answered. Only one of the six or seven issues raised was in the app itself. The app was waiting for its fourth review at time of posting.',
  lesson:
    'Audit App Store Connect as carefully as the binary before a first submission. Give each subscription its own promotional image or none, keep App Preview videos to plain screen recordings without device frames, keep plans and prices out of the cancellation message, and label any screen shown before a permission prompt with a neutral Continue. Point the reviewer to entitlements and to where each sensitive feature lives in the review notes, because some metadata cannot be changed once a version is in review.',
}