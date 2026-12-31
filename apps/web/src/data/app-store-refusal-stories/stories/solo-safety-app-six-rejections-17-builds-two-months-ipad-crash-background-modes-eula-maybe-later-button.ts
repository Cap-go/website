import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'solo-safety-app-six-rejections-17-builds-two-months-ipad-crash-background-modes-eula-maybe-later-button',
  batchId: 'batch-45',
  sortOrder: 184,
  title: 'Six rejections and 17 builds over two months, from iPad crashes to a single Maybe later button',
  guidelineLabel: 'Six rejections across several guidelines (numbers not stated)',
  tags: ['2-1', '3-1-2'],
  platform: 'iOS',
  body: 'A solo developer spent more than two months and 17 builds getting a personal safety app onto the App Store, and it was rejected six times along the way. The reasons changed from round to round: crashes on iPadOS, the background modes the app declared, missing EULA wording, and a permission screen whose only way out was a single Maybe later button. Each fix cleared one problem and the next submission surfaced another.',
  resolution: 'Approved after the sixth rejection and live on the App Store, with the Android version already live on Google Play.',
  lesson:
    'Most of these are checkable before you submit. Run the app on a real iPad even if it is iPhone only, declare only the background modes the app truly uses, add Terms of Use (EULA) links wherever you sell in app purchases or subscriptions, and make any screen shown before a system permission prompt lead straight to that prompt instead of offering a way to skip it. Keep a written checklist of every rejection so the same issue never costs a second round.',
}
