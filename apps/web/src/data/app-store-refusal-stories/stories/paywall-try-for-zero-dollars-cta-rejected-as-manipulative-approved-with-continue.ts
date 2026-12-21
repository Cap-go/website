import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'paywall-try-for-zero-dollars-cta-rejected-as-manipulative-approved-with-continue',
  batchId: 'batch-56',
  sortOrder: 216,
  title:
    'Subscription paywall rejected over "Try for $0.00" CTA as manipulative, approved four days later after switching button to "Continue"',
  guidelineLabel: 'Subscriptions / paywall wording (guideline number not stated)',
  tags: ['3-1-2'],
  platform: 'iOS',
  body: 'An iOS developer submitted an app with a subscription paywall offering a 3-day free trial converting to $39.99 per year alongside a $4.99 weekly plan. The main call-to-action button read "Try for $0.00" above a "No payment due now" sublabel. Another of the developer\'s own apps had already passed App Review with the exact same paywall layout. This time, App Review rejected the submission, boxed both the trial pricing block and the "Try for $0.00" button in red, and told the developer that the wording manipulates customers.',
  resolution:
    'Roughly four days after the rejection, the developer changed the paywall button label to simply "Continue" and resubmitted. The app was approved.',
  lesson:
    'A paywall CTA that passed on one of your apps can still be flagged as manipulative on another. Avoid zero-dollar button copy like "Try for $0.00" and use plain, neutral wording such as "Continue" next to clear post-trial pricing.',
}