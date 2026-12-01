import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'nutrition-finder-app-rejected-twice-under-4-3-after-a-one-minute-launch-in-review',
  batchId: 'batch-37',
  sortOrder: 160,
  title:
    'A meal finder app was rejected twice under 4.3 spam, and its server logs showed the reviewer device open it for one minute',
  guidelineLabel: 'Guideline 4.3',
  tags: ['4-3'],
  platform: 'iOS',
  body: 'The developers submitted an iOS app that finds meals matching a calorie target and a protein minimum while you travel. It was rejected under Guideline 4.3, spam, and then rejected a second time with the same generic wording. Neither notice named the app it was supposed to copy. They checked their server logs. The only sign ins with the review account happened weeks earlier, minutes after the first upload, and no search followed. On the day of the second rejection, a device on Apple\'s network opened the app one minute before the rejection arrived, loaded its startup settings and did nothing else. No sign in, no search, no main feature.',
  resolution:
    'They replied in App Store Connect asking for a real review, pointing out that the same app is live on another store and approved as an AI assistant plugin. They also found other developers reporting 4.3 rejections that arrived within minutes. No answer from App Review at time of posting.',
  lesson:
    'If your app talks to a server, log what happens during review. Timestamps showing the reviewer barely opened the app turn a vague 4.3 dispute into facts you can put in a reply or an appeal. Also make the review notes and screenshots show the one thing that makes your app different from the others in its category, because a 4.3 call is often made in the first seconds.',
}