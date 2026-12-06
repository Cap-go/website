import type { AppleRejectionStory } from '../types'

export const story: AppleRejectionStory = {
  id: 'ai-content-app-1-2-safeguards-questionnaire-and-3-2-f-termination-after-nine-years',
  batchId: 'batch-42',
  sortOrder: 175,
  title:
    'After nine years on Apple platforms, a developer got a 3.2(f) termination notice and an App Review Board demand for Guideline 1.2 safeguards',
  guidelineLabel: 'Guideline 1.2 User Generated Content and Program License Agreement 3.2(f)',
  tags: ['1-2', 'account-termination'],
  platform: 'Apple Developer Program',
  body: "An indie developer who had built apps for Apple platforms for more than nine years, and whose apps were the family's only income, posted that the developer account had been terminated. The developer pointed to Apple's App Review Guidelines update of October 16, 2026, which made Guideline 1.2 explicitly cover AI content. Two messages were shared. One was a Notice of Termination email from early December under Section 3.2(f) of the Apple Developer Program License Agreement, citing documented indications of fraudulent conduct. The other was an App Review Board reply on an appeal ticket, covering five versions of the app. It said the app lets people create, generate, upload or share content, and asked for proof of the safeguards Guideline 1.2 requires: written answers on how objectionable material is filtered before and after generation, how sexual or intimate edits of photos of real people are prevented, and whether the same controls cover every template, custom prompt and remotely delivered content. It also asked for one document listing every template, every template removed for this review and every blocked prompt or keyword, plus a screen recording on a physical device, at a public link with no login, showing the template catalog, a blocked attempt with both a custom prompt and an uploaded image, the reporting flow and the blocking flow. All of it was due within two business days.",
  resolution:
    'Not shared at time of posting. The App Review Board said it would contact the developer through App Store Connect once its evaluation was complete.',
  lesson:
    'Since the October 2026 guideline update, an app that generates images or text from what people type or upload is judged like a user generated content app under 1.2. Before you submit, have filtering on prompts, uploads and outputs, a report button, a block option and a written list of templates and blocked terms ready, so a two day deadline means sending a document and a video, not building safeguards in a hurry.',
}