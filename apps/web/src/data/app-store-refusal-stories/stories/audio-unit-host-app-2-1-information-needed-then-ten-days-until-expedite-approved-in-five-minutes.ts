import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'audio-unit-host-app-2-1-information-needed-then-ten-days-until-expedite-approved-in-five-minutes',
  batchId: 'batch-36',
  sortOrder: 158,
  title:
    'An Audio Unit host app got 2.1 Information Needed in 30 minutes, then waited 10 days until an expedite request cleared it in five minutes',
  guidelineLabel: 'Guideline 2.1',
  tags: ['2-1', 'endless-review'],
  platform: 'iOS',
  body: 'A developer released an app whose only real job was to install an Audio Unit extension for music software. The app itself had little functionality beyond some help content, and the developer worried that would not pass review. About 30 minutes after submission, App Review rejected it under Guideline 2.1, Information Needed, New App Submission.',
  resolution:
    'The developer sent an explanatory video and a written description the same day and resubmitted. The submission then sat for 10 days with no movement. The developer filed an Expedited App Review request, and the app was approved about five minutes later.',
  lesson:
    'An app that mainly hosts an extension can pass, but the reviewer has to see how the extension is used. Put a short video and clear setup steps in the review notes from the first submission. If a resubmission stalls for well over a week, an expedite request is worth trying, though it is never guaranteed.',
}