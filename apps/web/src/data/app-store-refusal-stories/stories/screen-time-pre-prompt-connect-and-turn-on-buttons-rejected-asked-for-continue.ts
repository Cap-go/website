import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'screen-time-pre-prompt-connect-and-turn-on-buttons-rejected-asked-for-continue',
  batchId: 'batch-41',
  sortOrder: 172,
  title:
    'A new app was rejected a second time because the screen before the Screen Time prompt said Connect and Turn On instead of Continue',
  guidelineLabel: 'Guideline number not stated, matches the 5.1.1(iv) pre-permission rule',
  tags: ['5-1-1'],
  platform: 'iOS',
  body: "A developer's new iOS app showed an explanation screen right before the system Screen Time permission prompt, with buttons labeled Connect and Turn On. App Review rejected version 1.0 for the second time because of those labels and asked that they say Continue. The app history shows the timeline. The first rejection came 28 minutes after review started, and the post did not say what it was about. The developer resubmitted about three and a half days later, the build waited a little over three days before review started again, and the second rejection landed about two hours into review. The developer changed the button text and resubmitted about four hours later, then asked other developers whether to request an expedited review. Most replies said to keep expedited requests for critical bug fixes or dated events, not a label change.",
  resolution:
    'Not shared at time of posting. The fixed build with Continue buttons was back in Waiting for Review the same evening.',
  lesson:
    'The screen before a system permission prompt should only explain and then hand off, and Apple expects a neutral button like Continue or Next there. Labels such as Connect, Allow or Turn On read as if your screen is the permission itself. Check every pre-permission screen, including Screen Time, camera and Health, before you submit.',
}