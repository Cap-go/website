import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'ten-year-developer-first-4-3-a-spam-game-stuck-in-extended-review-call-with-app-review',
  batchId: 'batch-49',
  sortOrder: 195,
  title:
    "After more than ten years and dozens of approved apps, a developer's game got a first 4.3(a) spam rejection and a stuck review, so they asked App Review on the phone",
  guidelineLabel: 'Guideline 4.3(a) Design, Spam',
  tags: ['4-3', 'endless-review'],
  platform: 'iOS',
  body: 'A developer with more than ten years on the platform and dozens of shipped apps had one game rejected under 4.3(a), Design, Spam, for the first time, and the game then stayed stuck in an extended review. They had already removed ads and added new features. During a call of about 20 minutes, an App Review staff member said reviewers cannot see exactly what triggered a spam flag, which can come from metadata, the concept or the binary. The reviewer thought the concept was original, asked whether the game used Unity, and suggested some packages might resemble those in other games. The advice was to make meaningful changes with each submission, including removing features and not only adding them, and to refresh any metadata that looks generic. Resubmitting is not grounds for termination by itself, but sending the same binary and metadata again and again can put the account at risk. An appeal was described as the step to take once every reasonable change has been tried, and a new review is still possible after a denied appeal. The reviewer also said flagged apps get a slower, more thorough review.',
  resolution:
    'The developer shared the advice publicly while the game was still dealing with the rejection. The final outcome was not shared, and the developer noted this was one reviewer\'s view, not an official Apple statement.',
  lesson:
    'A 4.3(a) rejection usually does not name its trigger, so treat metadata, concept and code as suspects. Make each resubmission visibly different, consider removing generic features and shared template or engine assets rather than only adding new ones, and save the appeal for when you have run out of real changes.',
}