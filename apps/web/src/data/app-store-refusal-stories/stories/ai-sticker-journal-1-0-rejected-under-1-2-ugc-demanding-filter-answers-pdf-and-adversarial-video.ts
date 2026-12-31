import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'ai-sticker-journal-1-0-rejected-under-1-2-ugc-demanding-filter-answers-pdf-and-adversarial-video',
  batchId: 'batch-55',
  sortOrder: 214,
  title:
    'AI photo-to-sticker journal 1.0 rejected under Guideline 1.2 with a compliance packet demanding filter answers, a blocked-keyword PDF, and an adversarial test video',
  guidelineLabel: 'Guideline 1.2 Safety (User Generated Content)',
  tags: ['1-2'],
  platform: 'iOS',
  body: 'Version 1.0 of an iOS AI sticker journal that turns everyday photos into stickers was rejected for a single reason: Guideline 1.2 (User Generated Content), with no bugs, payment issues, or metadata problems cited. Because the app uses AI to transform uploaded photos, App Review evaluated it like a general AI image generator and requested proof that users cannot generate sexually explicit or nonconsensual intimate images from photos of real people. The review notice required three items in App Store Connect: written answers explaining how text prompts, uploaded photos, and generated results are filtered (before generation, after, or both) and how violations are enforced; a single PDF listing every template, blocked prompts and keywords, and adversarial testing results; and a real-device screen recording showing the app blocking an objectionable prompt and photo along with the full report-content and block-user flows.',
  resolution:
    'Pending as of posting. The developer began compiling the required written compliance answers, blocked-prompt PDF documentation, and real-device adversarial test video to reply in App Store Connect.',
  lesson:
    'Even playful AI photo tools face full Guideline 1.2 safety scrutiny. Prepare your prompt and image moderation documentation, blocked-keyword list, adversarial test evidence, and report/block flows before submitting version 1.0.',
}