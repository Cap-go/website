import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'paywall-showed-the-same-yearly-plan-twice-free-trial-toggle-rejected-3-1-2-c',
  batchId: 'batch-39',
  sortOrder: 168,
  title:
    'A paywall that showed the same yearly plan twice, once with a free trial and once with a cheap first month, was rejected as a free trial toggle',
  guidelineLabel: 'Guideline 3.1.2(c) Subscriptions',
  tags: ['3-1-2', 'metadata'],
  platform: 'iOS',
  body: "A developer's paywall offered the same yearly subscription two ways. One option came with a 7 day free trial, the other with a discounted first month. App Review rejected it under Guideline 3.1.2(c) and described the setup as a toggle that lets users add or remove a free trial.",
  resolution: 'They changed the paywall so each plan has a single introductory offer.',
  lesson:
    'Two versions of the same plan that differ only in their intro offer read to Apple like a free trial switch, which it does not allow. Give each plan one introductory offer, and if you want to test different offers, test them across users instead of showing both on one screen.',
}