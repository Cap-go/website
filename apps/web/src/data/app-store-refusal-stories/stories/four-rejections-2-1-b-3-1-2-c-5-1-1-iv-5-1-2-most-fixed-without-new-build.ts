import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'four-rejections-2-1-b-3-1-2-c-5-1-1-iv-5-1-2-most-fixed-without-new-build',
  batchId: 'batch-52',
  sortOrder: 205,
  title: 'Four App Store rejections under four different guidelines, and most of them were fixed without uploading a new build',
  guidelineLabel: 'Guidelines 2.1(b), 3.1.2(c), 5.1.1(iv) and 5.1.2',
  tags: ['2-1', '3-1-2', '5-1-1', '5-1-2'],
  platform: 'iOS',
  body: 'A developer shared the four App Store rejections they had collected and how each one was cleared. Under 2.1(b), the build used a subscription, but the In-App Purchase was not attached to the version sent for review. Under 3.1.2(c), the auto-renewing subscription had no working Terms of Use (EULA) link in the metadata. Under 5.1.1(iv), a custom screen shown before the system permission prompt had a button labeled Allow, which Apple treats as nudging users to grant access. Under 5.1.2, the reviewer believed the app uploaded the user\'s contacts without consent. It did not, but nothing on screen made that clear.',
  resolution:
    'The developer attached the purchase to the version page, added the Terms of Use link to the description and a Terms link on the paywall, relabeled the pre-permission button to Continue, and answered the contacts concern with a Resolution Center reply explaining exactly what is read, where it goes and when the user agrees. By the developer\'s account, most of the four were fixed without uploading a new build.',
  lesson:
    'Read the guideline number, not only the reviewer\'s summary, and ask whether the fix is metadata or a reply before you touch code. Attach first subscriptions to the version, link Terms of Use in both the app and the listing, keep pre-permission buttons neutral, and make data flows visible on screen, because reviewers judge only what they can see.',
}