import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'ipad-crash-rejection-after-13-days-no-crash-logs-new-build-13-more-days-in-review',
  batchId: 'batch-44',
  sortOrder: 181,
  title:
    'A new app waited 13 days, was rejected for crashing on iPad with no crash logs attached, then the fixed build sat in review 13 more days',
  guidelineLabel: 'Crash on iPad (guideline number not stated)',
  tags: ['endless-review'],
  platform: 'iOS',
  body: 'A team submitted a brand new app in early November. Review took 13 days and ended in a rejection saying the app crashed on an iPad, but the rejection came without any crash logs, so the team had nothing to debug from. They submitted a new build the next day and asked App Review for the missing logs. Thirteen days later that build was still in review, with no answer about the logs and no decision on the new build. Close to a month had gone by without a proper review, and the team turned to public posts asking App Review to look at it.',
  resolution:
    'Not resolved at time of posting. The new build was still in review after 13 days and the crash logs had not been shared.',
  lesson:
    'Reviewers often run iPhone apps on an iPad, so test on a real iPad and in iPad compatibility mode before you submit. If a crash rejection arrives without logs, ask for them in the same Resolution Center thread, and in parallel request an expedited review that mentions the missing logs, because a new build alone can wait as long as the first one.',
}