import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'slow-motion-video-app-rejected-guideline-5-fraudulent-or-reckless-approved-after-clarification-no-changes',
  batchId: 'batch-52',
  sortOrder: 204,
  title:
    'A simple slow motion video app was rejected under Guideline 5 for encouraging fraudulent or reckless activity, then approved without a single change',
  guidelineLabel: 'Guideline 5 Legal',
  tags: ['5-0', 'endless-review'],
  platform: 'iOS',
  body: 'A developer submitted a new utility app that does one thing: it imports a normal speed video from the camera roll and turns it into slow motion. It is free with a watermark, and a one time purchase removes the watermark. App Review rejected it under Guideline 5, Legal, saying the app encourages fraudulent or reckless activity. The rejection did not say which feature or screen led to that conclusion, and the developer could not see any link between the app and the guideline.',
  resolution:
    'Instead of changing the app and resubmitting, the developer replied to App Review and asked what the rejection referred to. The app was later approved without any changes, 18 days into the process by the developer\'s count. The developer said they had almost given up and removed the app.',
  lesson:
    'A rejection that does not match your app can be a reviewer mistake. Before you rebuild anything, reply in App Store Connect, ask which screen or feature triggered the guideline, and describe in one or two sentences what the app actually does. Waiting for that answer can take longer than a normal review, so keep a buffer before any launch date.',
}