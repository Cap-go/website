import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'update-three-weeks-waiting-for-review-expedite-and-email-silent-phone-escalation-after-hours',
  batchId: 'batch-44',
  sortOrder: 183,
  title: 'An update sat in Waiting for Review for three weeks, and only a phone call that took hours got anyone to look',
  guidelineLabel: 'Endless review (no rejection)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: "A developer's latest update spent almost three weeks without leaving the Waiting for Review state. It had not been rejected, so there was nothing to reply to. After two weeks the developer requested an expedited review and emailed support, and got no answer. They then called Apple, waited on hold for more than an hour, and after about two and a half hours in total reached a person who escalated the case. That person confirmed the update had already been in the expedited queue for several days but could not say why it was taking so long. Another developer in the same thread said their own app went back and forth with review more than five times, about a week each round, and only got through after filing an appeal, which is a separate request from an expedited review.",
  resolution:
    'Escalated by phone after about two and a half hours. No explanation for the delay was given, and the outcome of the review was not shared at time of posting.',
  lesson:
    'Waiting for Review has no published maximum. Ship updates well before any date that matters, and if one is stuck for more than a week, use every channel: an expedited review request, a support email and a phone call. If a submission keeps bouncing between rejections and long waits, an appeal to the App Review Board is a separate route from expedited review.',
}