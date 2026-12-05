import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'chat-video-app-three-1-1-6-fake-chat-rejections-extended-review-warning-one-screen-removed',
  batchId: 'batch-40',
  sortOrder: 169,
  title:
    'A first app for making chat style videos got three 1.1.6 rejections and an Extended Review warning, and the real problem was one screen',
  guidelineLabel: 'Guideline 1.1.6 Objectionable Content',
  tags: ['objectionable-content', 'endless-review'],
  platform: 'iOS',
  body: "A solo developer's first iOS app let people make videos that look like chat conversations: you create characters, write a script, and the app animates it. After nine days in review it was rejected under Guideline 1.1.6 for letting users create fake chat conversations. The developer suspected the listing, because a keyword tool had suggested the word fake, so they removed it, framed the app around fictional dialogue and resubmitted. Ten days later the same 1.1.6 rejection came back with no extra detail, this time with an Extended Review warning that repeated submissions could mean longer reviews and removal from the Developer Program. The developer spent about two weeks rebuilding the app around video game style dialogue boxes with no chat bubbles, and submitted it on the same app record to avoid a 4.3 spam flag. On a phone call, an App Review representative said it looked like another 1.1.6 rejection and pointed to one screen where users could paste their dialogue as highlighted text, which looked a bit like a chat. The third rejection arrived right after the call.",
  resolution:
    'They removed that screen and resubmitted. After about three weeks of waiting, the app went into review and was approved roughly ten minutes later.',
  lesson:
    'Under 1.1.6, Apple looks at what an app lets users create, and similar apps already on the store are no guarantee yours will pass. Keep words like fake out of your keywords and description, and when a rejection gives no detail, ask for a call early so you learn which exact screen is the problem before you rebuild the whole app.',
}