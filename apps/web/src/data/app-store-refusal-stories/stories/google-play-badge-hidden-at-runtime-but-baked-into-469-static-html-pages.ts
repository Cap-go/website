import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'google-play-badge-hidden-at-runtime-but-baked-into-469-static-html-pages',
  batchId: 'batch-49',
  sortOrder: 196,
  title:
    'The app hid its Google Play badge on iPhone at runtime, but Apple rejected it because the badge was still baked into 469 static HTML pages',
  guidelineLabel: 'Mention of another app store inside the app (guideline number not shared)',
  tags: ['2-3-10'],
  platform: 'iOS',
  body: 'A developer whose app ships a large set of static HTML pages already had code that hid the Google Play badge when running on an iPhone. Apple rejected the app anyway, because the badge was still present in 469 of the bundled static pages, and a runtime check does not remove what is inside the files.',
  resolution:
    'The developer replaced the runtime check with a build time step that strips the badge from the iOS bundle, which brought the number of pages containing it down to zero.',
  lesson:
    'Reviewers can find content that your code hides at runtime, because it still ships in the bundle. If you share web content between platforms, remove other store badges, links and names from the iOS build at build time, then search the final bundle for them before you submit.',
}