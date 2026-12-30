import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-submission-mac-and-vision-pro-rejected-in-app-purchases-attached-to-other-version',
  batchId: 'batch-62',
  sortOrder: 237,
  title: "A first submission to Mac and Apple Vision Pro at once was rejected because the in-app purchases were attached to the other platform's version",
  guidelineLabel: 'Missing in-app purchases (guideline number not shared)',
  tags: ['metadata'],
  platform: 'macOS',
  body: 'A first time developer submitted one app with in-app purchases for both Mac and Apple Vision Pro, hoping to launch before Christmas. Because the first in-app purchases can go in with only one version, they attached them to the Mac version and submitted it ahead of the Vision Pro version. App Review looked at the Vision Pro version first and rejected it for missing in-app purchases, which were still waiting in the Mac submission. The developer also lost one product ID by creating a one time purchase on the subscriptions page. Product IDs cannot be reused even after deletion, so the code had to change and the build had to be uploaded again.',
  resolution:
    'After days of waiting for the Mac review, the developer pulled the Mac version, attached the purchases to the Vision Pro version and submitted again, accepting a launch after the holidays. The final outcome had not been shared at time of posting.',
  lesson:
    'Each platform has its own review queue, so submitting one platform first does not mean it is reviewed first. If an app sells in-app purchases, ship one platform first with its purchases, get it approved, then add the others. Create each product type on the right page, since a deleted product ID is gone for good.',
}