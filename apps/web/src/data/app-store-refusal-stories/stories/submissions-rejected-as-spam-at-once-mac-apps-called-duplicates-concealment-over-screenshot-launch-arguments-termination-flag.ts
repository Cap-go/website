import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'submissions-rejected-as-spam-at-once-mac-apps-called-duplicates-concealment-over-screenshot-launch-arguments-termination-flag',
  batchId: 'batch-47',
  sortOrder: 189,
  title:
    'Several submissions rejected as spam at once, Mac apps called duplicates of iOS apps, then the account was flagged for termination',
  guidelineLabel: 'Guideline 4.3 Spam and a concealment finding, then a termination flag',
  tags: ['4-3', '2-3-1', 'account-termination'],
  platform: 'Apple Developer Program',
  body: 'A small studio with several apps on one developer account got a handful of rejections that the developers believed were automated false positives. App Review rejected their pending submissions as spam all at once, including Mac apps that shared no code with the iOS apps they were said to duplicate. One rejection also accused the team of trying to conceal functionality, when the only thing that could look hidden was a set of launch arguments the team used to automate App Store screenshots. Soon after, the system marked the whole account for termination.',
  resolution:
    'The team called Apple and held for more than 30 minutes, only to be told that nothing like this could be handled by phone and that App Store Connect was the only channel. A request for escalation got the same written answer. Two days after first asking publicly for help, the team was still requesting callbacks and looking for anyone who could look at the account. Another developer suggested stating in the review notes that the launch arguments exist only for screenshot automation. Unresolved at time of posting.',
  lesson:
    'When several apps live on one account, a single spam finding can spread to every pending submission and then to the account itself. Explain in the review notes how each app, and especially each Mac version, differs from the others, and mention any debug or screenshot automation code paths a reviewer might stumble on, or keep them out of release builds entirely. Keep a written record of every contact, because phone support may not be able to act on review decisions.',
}