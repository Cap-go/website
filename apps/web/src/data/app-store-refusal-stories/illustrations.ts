import type { AppleRejectionStory, AppleRejectionStoryTag } from './types'

/** Visual variant within a tag family (stack depth, accent position, etc.). */
export function getStoryIllustrationVariant(story: AppleRejectionStory, allStories: AppleRejectionStory[]): number {
  const primaryTag = story.tags[0]
  const siblings = allStories.filter((entry) => entry.tags[0] === primaryTag)
  const index = siblings.findIndex((entry) => entry.id === story.id)
  return index >= 0 ? index : 0
}

export function getStoryPrimaryIllustrationTag(story: AppleRejectionStory): AppleRejectionStoryTag {
  return story.tags[0]
}

const storyIllustrationAltById: Partial<Record<string, string>> = {
  'enrollment-rejected-final-decision-no-reason-reapplied-different-apple-account-approved-in-a-day':
    'Abstract illustration of enrollment rejected as final decision with no reason, then approved on a new Apple Account in a day',
  'company-enrollment-in-review-three-weeks-three-support-emails-no-reply':
    'Abstract illustration of organization enrollment stuck in review over three weeks with unanswered Developer Support emails',
}

export function storyIllustrationAlt(story: AppleRejectionStory): string {
  const customAlt = storyIllustrationAltById[story.id]
  if (customAlt) return customAlt
  if (story.tags.includes('enrollment-account')) {
    return `Abstract illustration for an Apple Developer Program enrollment issue about ${story.guidelineLabel}`
  }
  if (story.platform === 'Apple Developer Program') {
    return `Abstract illustration for an Apple Developer Program account issue about ${story.guidelineLabel}`
  }
  return `Abstract illustration for an App Store rejection about ${story.guidelineLabel}`
}

export const illustrationAssetPath = (tag: AppleRejectionStoryTag, variant: number) =>
  `/app-store-refusal-horror-story/illustrations/${tag}-${variant}.svg`
