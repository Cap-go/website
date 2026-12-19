import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'first-app-stuck-nearly-three-months-two-22-day-review-waits-while-live-on-other-stores',
  batchId: 'batch-54',
  sortOrder: 211,
  title:
    'First iOS app stuck nearly three months across two 22-day review waits while already live on two other app stores',
  guidelineLabel: 'Endless review',
  tags: ['endless-review'],
  platform: 'iOS',
  body: 'A developer enrolled in the Apple Developer Program to ship a first-time iOS app that had already been approved and published on Google Play and another mobile app store. The initial App Store submission waited 22 days before being rejected. After revising the submission, the developer resubmitted, canceled, and resubmitted again.',
  resolution:
    'Nearly three months into the launch attempt, build 1.0.2 (submitted November 24) was still sitting in Waiting for Review roughly 22 days later, despite Apple stating that most submissions are reviewed within 48 hours.',
  lesson:
    'Published average turnaround times do not protect first-time submissions from multi-week queues. Avoid canceling and resubmitting unless you have a concrete build fix, and decouple cross-platform launch dates so an iOS review stall does not hold back other releases.',
}