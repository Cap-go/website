import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'game-rejected-on-christmas-day-over-web-only-unlock-code-left-in-ios-binary',
  batchId: 'batch-61',
  sortOrder: 232,
  title:
    "After five productivity apps sailed through review, a developer's game was rejected on Christmas Day for a web-only unlock code left in the iOS build",
  guidelineLabel: 'Business guideline (digital content unlocked by code instead of In-App Purchase)',
  tags: ['3-1-1'],
  platform: 'iOS',
  body: "After five of a developer's productivity apps passed App Review without trouble, a game they submitted was rejected on Christmas Day. Apple cited its business guideline because digital content in the game could be unlocked by code rather than only through In-App Purchase. The developer noted that the unlock code path was built only for the web version of the game and was never meant to ship inside the iOS build.",
  resolution:
    'The developer stripped the web-only unlock code path out of the iOS build, explained the removal in App Store Connect, and resubmitted the game. At the time of posting, the build was back in Waiting for Review.',
  lesson:
    'App Review evaluates what is inside the shipped iOS binary, not what a code path was intended for. When sharing code between web and iOS, strip web-only license or promo-code unlock flows out of the iOS build at compile time before submitting.',
}