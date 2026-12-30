import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'ai-built-voice-note-app-rejected-for-unclear-data-use-and-vague-microphone-prompt',
  batchId: 'batch-62',
  sortOrder: 236,
  title: 'A voice note app built in 12 days was rejected because its data use and microphone prompt were not explained clearly',
  guidelineLabel: 'Privacy, data use and permission purpose text (guideline number not shared)',
  tags: ['5-1-1'],
  platform: 'iOS',
  body: 'A developer used an AI coding assistant to build, in 12 days, an iOS app that turns voice notes into tasks, reminders or journal entries. App Review rejected it for two reasons: the developer had not stated clearly what user data the app uses, and the microphone permission prompt did not explain why the app needed the microphone.',
  resolution: 'Both fixes were paperwork rather than code. The developer fixed them in a day, and the app was approved a couple of days after resubmitting.',
  lesson:
    'Coding tools can write the app but rarely fill in the privacy side for you. Before submitting, make sure the data use you declare matches what the app actually collects, and write each permission prompt as a specific sentence that says what the access is for in your app.',
}