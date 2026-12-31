import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'focus-app-stopped-by-automated-checks-missing-eula-link-and-family-controls-entitlement',
  batchId: 'batch-36',
  sortOrder: 159,
  title:
    'A focus timer app was stopped by two automated messages, a missing Terms of Use link and no Family Controls entitlement',
  guidelineLabel: 'Guideline 3.1.2',
  tags: ['3-1-2', 'metadata'],
  platform: 'iOS',
  body: 'A solo developer submitted a focus timer app with auto renewable subscriptions, and the review could not proceed. Two automated messages came back. The first said the App Store metadata had no working link to the Terms of Use (EULA), and that apps using the standard Apple EULA must link it in the App Description for every localization. The second said an automated analysis found Screen Time APIs in the app, but the build had been submitted without the Family Controls entitlement.',
  resolution:
    "Apple's message gave two options: request the Family Controls entitlement and, once approved, add it to the app and its Screen Time extensions, or remove the Screen Time APIs before resubmitting. The developer's takeaway was to add the EULA link to every localized description and to get Family Controls distribution approval for the app and its extensions. Whether the app has been approved since was not shared.",
  lesson:
    'Some checks run before a human ever opens the build. If you use Family Controls, Managed Settings or Device Activity, request the distribution entitlement early, since Apple has to approve it, and make sure every extension carries it too. For subscriptions, add a Terms of Use link to every localized description, not only the primary language.',
}