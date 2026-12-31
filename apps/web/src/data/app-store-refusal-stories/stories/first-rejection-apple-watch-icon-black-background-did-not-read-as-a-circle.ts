import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-rejection-apple-watch-icon-black-background-did-not-read-as-a-circle',
  batchId: 'batch-38',
  sortOrder: 165,
  title: 'A first App Review rejection was about the Apple Watch icon, whose black background disappeared on a round watch face',
  guidelineLabel: 'App icon (guideline number not stated)',
  tags: ['metadata'],
  platform: 'iOS',
  body: 'A small team got its first App Review rejection, and it was not about a feature or a purchase. It was the Apple Watch icon. The icon used a black background, and on a round watch face it blended into the dark screen, so it did not read as a circle.',
  resolution: 'They changed the icon background to violet and resubmitted the same day.',
  lesson:
    'Check every icon in the context where it will actually show up, not only on a white canvas. A watch icon sits on a black, round face, so a dark background can make it look broken. Preview all icon sizes on real devices before you submit.',
}