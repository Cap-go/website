import type { AppleRejectionStory, AppleRejectionStoryTag } from './types'
import { appleRejectionStoryTagLabels } from './types'

const storyModules = import.meta.glob<{ story: AppleRejectionStory }>('./stories/*.ts', { eager: true })

export const appleRejectionStories: AppleRejectionStory[] = Object.values(storyModules)
  .map((module) => module.story)
  .sort((left, right) => left.sortOrder - right.sortOrder)

const appleRejectionStoryBatchDefinitions = [
  { id: 'batch-1', label: 'Batch 1', publishedOn: '2026-10-19' },
  { id: 'batch-2', label: 'Batch 2', publishedOn: '2026-10-22' },
  { id: 'batch-3', label: 'Batch 3', publishedOn: '2026-10-23' },
  { id: 'batch-4', label: 'Batch 4', publishedOn: '2026-10-24' },
  { id: 'batch-5', label: 'Batch 5', publishedOn: '2026-10-25' },
  { id: 'batch-6', label: 'Batch 6', publishedOn: '2026-10-26' },
  { id: 'batch-7', label: 'Batch 7', publishedOn: '2026-10-27' },
  { id: 'batch-8', label: 'Batch 8', publishedOn: '2026-10-28' },
  { id: 'batch-9', label: 'Batch 9', publishedOn: '2026-10-29' },
  { id: 'batch-10', label: 'Batch 10', publishedOn: '2026-10-30' },
  { id: 'batch-11', label: 'Batch 11', publishedOn: '2026-10-31' },
  { id: 'batch-12', label: 'Batch 12', publishedOn: '2026-11-01' },
  { id: 'batch-13', label: 'Batch 13', publishedOn: '2026-11-02' },
  { id: 'batch-14', label: 'Batch 14', publishedOn: '2026-11-03' },
  { id: 'batch-15', label: 'Batch 15', publishedOn: '2026-11-04' },
  { id: 'batch-16', label: 'Batch 16', publishedOn: '2026-11-05' },
  { id: 'batch-17', label: 'Batch 17', publishedOn: '2026-11-06' },
  { id: 'batch-18', label: 'Batch 18', publishedOn: '2026-11-07' },
  { id: 'batch-19', label: 'Batch 19', publishedOn: '2026-11-10' },
  { id: 'batch-20', label: 'Batch 20', publishedOn: '2026-11-11' },
  { id: 'batch-21', label: 'Batch 21', publishedOn: '2026-11-12' },
  { id: 'batch-22', label: 'Batch 22', publishedOn: '2026-11-13' },
  { id: 'batch-23', label: 'Batch 23', publishedOn: '2026-11-14' },
  { id: 'batch-24', label: 'Batch 24', publishedOn: '2026-11-15' },
  { id: 'batch-25', label: 'Batch 25', publishedOn: '2026-11-18' },
  { id: 'batch-26', label: 'Batch 26', publishedOn: '2026-11-19' },
  { id: 'batch-27', label: 'Batch 27', publishedOn: '2026-11-20' },
  { id: 'batch-28', label: 'Batch 28', publishedOn: '2026-11-21' },
  { id: 'batch-29', label: 'Batch 29', publishedOn: '2026-11-22' },
  { id: 'batch-30', label: 'Batch 30', publishedOn: '2026-11-23' },
  { id: 'batch-31', label: 'Batch 31', publishedOn: '2026-11-24' },
  { id: 'batch-32', label: 'Batch 32', publishedOn: '2026-11-25' },
  { id: 'batch-33', label: 'Batch 33', publishedOn: '2026-11-26' },
  { id: 'batch-34', label: 'Batch 34', publishedOn: '2026-11-27' },
  { id: 'batch-35', label: 'Batch 35', publishedOn: '2026-11-28' },
  { id: 'batch-36', label: 'Batch 36', publishedOn: '2026-11-29' },
  { id: 'batch-37', label: 'Batch 37', publishedOn: '2026-12-01' },
  { id: 'batch-38', label: 'Batch 38', publishedOn: '2026-12-02' },
  { id: 'batch-39', label: 'Batch 39', publishedOn: '2026-12-03' },
  { id: 'batch-40', label: 'Batch 40', publishedOn: '2026-12-04' },
  { id: 'batch-41', label: 'Batch 41', publishedOn: '2026-12-05' },
  { id: 'batch-42', label: 'Batch 42', publishedOn: '2026-12-06' },
  { id: 'batch-43', label: 'Batch 43', publishedOn: '2026-12-07' },
  { id: 'batch-44', label: 'Batch 44', publishedOn: '2026-12-08' },
  { id: 'batch-45', label: 'Batch 45', publishedOn: '2026-12-09' },
  { id: 'batch-46', label: 'Batch 46', publishedOn: '2026-12-10' },
  { id: 'batch-47', label: 'Batch 47', publishedOn: '2026-12-11' },
  { id: 'batch-48', label: 'Batch 48', publishedOn: '2026-12-12' },
  { id: 'batch-49', label: 'Batch 49', publishedOn: '2026-12-13' },
  { id: 'batch-50', label: 'Batch 50', publishedOn: '2026-12-15' },
  { id: 'batch-51', label: 'Batch 51', publishedOn: '2026-12-16' },
  { id: 'batch-52', label: 'Batch 52', publishedOn: '2026-12-17' },
  { id: 'batch-53', label: 'Batch 53', publishedOn: '2026-12-18' },
  { id: 'batch-54', label: 'Batch 54', publishedOn: '2026-12-19' },
  { id: 'batch-55', label: 'Batch 55', publishedOn: '2026-12-20' },
  { id: 'batch-56', label: 'Batch 56', publishedOn: '2026-12-21' },
  { id: 'batch-57', label: 'Batch 57', publishedOn: '2026-12-22' },
  { id: 'batch-58', label: 'Batch 58', publishedOn: '2026-12-23' },
  { id: 'batch-59', label: 'Batch 59', publishedOn: '2026-12-24' },
  { id: 'batch-60', label: 'Batch 60', publishedOn: '2026-12-25' },
  { id: 'batch-61', label: 'Batch 61', publishedOn: '2026-12-28' },
  { id: 'batch-62', label: 'Batch 62', publishedOn: '2026-12-30' },
  { id: 'batch-63', label: 'Batch 63', publishedOn: '2026-12-31' },
  { id: 'batch-64', label: 'Batch 64', publishedOn: '2027-01-01' },
] as const

export const appleRejectionStoryBatches = appleRejectionStoryBatchDefinitions.map((batch) => ({
  ...batch,
  storyCount: appleRejectionStories.filter((story) => story.batchId === batch.id).length,
}))

export const appleRejectionStoryTags: AppleRejectionStoryTag[] = [
  '1-2',
  '1-4-2',
  '4-3',
  '4-2-6',
  '3-1-1',
  '3-1-2',
  '3-1-3',
  '3-2-2',
  '5-1-1',
  '5-1-2',
  '5-2-3',
  '5-6-4',
  '5-6',
  '2-5-19',
  '2-4-5',
  '2-1',
  '2-3-6',
  '2-3-10',
  '2-3-1',
  '2-3-2',
  '5-0',
  '2-3-7',
  '4-2',
  'metadata',
  'endless-review',
  'account-termination',
  'login-requirement',
  'login',
  'objectionable-content',
  'enrollment-account',
  'simulated-gambling',
  'fake-documents',
  'ai-data-sharing',
  'kids-category',
]

export type { AppleRejectionStory, AppleRejectionStoryTag } from './types'
export { appleRejectionStoryTagLabels }

export const appleRejectionStoriesContentPath = 'apps/web/src/data/app-store-refusal-stories/stories'

export { appleRejectionStoryMedia, getAppleRejectionStoryMedia } from './storyMedia'
export type { AppleRejectionStoryMedia } from './storyMedia'
