import rawPluginMigrations from './pluginMigrations.json'

export interface PluginMigrationComparisonRow {
  feature: string
  capgo: string
  alternative: string
}

export interface PluginMigrationStep {
  name: string
  text: string
  code?: string
}

export interface PluginMigrationApiRow {
  previous: string
  capgo: string
  notes: string
}

export interface PluginMigrationFaqItem {
  question: string
  answer: string
}

export interface PluginMigrationNextStepCta {
  eyebrow: string
  title: string
  description: string
  primaryLabel: string
  primaryPath: string
  secondaryLabel: string
  secondaryPath: string
  highlights: string[]
}

export interface PluginMigrationGuide {
  slug: string
  packageName: string
  docsSlug: string
  pluginTitle: string
  metaTitle: string
  metaDescription: string
  keywords: string
  eyebrow: string
  heading: string
  lead: string
  competitors: string[]
  comparisonRows: PluginMigrationComparisonRow[]
  whenToKeepAlternative: string[]
  migrationSteps: PluginMigrationStep[]
  beforeCode: string
  afterCode: string
  apiMapping: PluginMigrationApiRow[]
  nextStepCta: PluginMigrationNextStepCta
  faq: PluginMigrationFaqItem[]
}

export const pluginMigrationGuides: PluginMigrationGuide[] = rawPluginMigrations as PluginMigrationGuide[]

export const pluginMigrationBySlug = new Map<string, PluginMigrationGuide>(pluginMigrationGuides.map((guide) => [guide.slug, guide]))
