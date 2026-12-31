import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'react-native-app-one-rejection-three-reasons-google-sign-in-without-apple-google-play-mention-prices-for-unsold-items',
  batchId: 'batch-47',
  sortOrder: 190,
  title:
    'One rejection email, three separate reasons: a Google login with no Apple option, a Google Play mention, and prices for things not on sale yet',
  guidelineLabel: 'Login services, mentions of another platform and unavailable prices (guideline numbers not stated)',
  tags: ['login', '2-3-10', 'metadata'],
  platform: 'iOS',
  body: 'A solo developer shipping a React Native app to both the App Store and Google Play got a single rejection that listed three unrelated problems. The app offered sign in with Google but no Sign in with Apple. Somewhere in the app or its listing it mentioned Google Play. And it showed prices for things the app did not sell yet.',
  resolution:
    'The developer listed this rejection as one of the biggest time costs of getting the app onto both stores alone. How long the fixes took was not shared.',
  lesson:
    'Cross platform apps collect this kind of rejection easily, because copy and features are often written with both stores in mind. Before submitting to Apple, search the build and the listing for other store names, offer Sign in with Apple or another privacy focused login next to any third party login, and remove prices for anything that cannot actually be bought yet.',
}