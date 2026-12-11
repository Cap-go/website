import { describe, expect, test } from 'bun:test'
import { pluginMigrationBySlug, pluginMigrationGuides } from '../src/data/pluginMigrations'

const expectedSlugs = [
  'capacitor-secure-storage',
  'capacitor-barcode-scanner',
  'capacitor-edge-to-edge',
  'capacitor-native-settings',
  'capacitor-badge',
  'capacitor-app-update',
  'capacitor-file-opener',
  'capacitor-media-saver',
  'capacitor-oauth',
  'capacitor-ocr',
] as const

const allowedCtaPaths = new Set(['live-update', 'native-build', 'notifications', 'enterprise', 'ionic-enterprise-plugins', 'simulator', 'plugins/tailwind-capacitor'])

describe('pluginMigrationGuides', () => {
  test('includes all 10 plugin migration guides with unique slugs and map lookup', () => {
    expect(pluginMigrationGuides).toHaveLength(expectedSlugs.length)
    expect(pluginMigrationBySlug.size).toBe(expectedSlugs.length)

    const slugs = pluginMigrationGuides.map((guide) => guide.slug)
    expect(new Set(slugs).size).toBe(expectedSlugs.length)

    for (const slug of expectedSlugs) {
      expect(pluginMigrationBySlug.has(slug)).toBe(true)
      const entry = pluginMigrationBySlug.get(slug)
      expect(entry?.slug).toBe(slug)
      expect(entry?.packageName).toBe(`@capgo/${slug}`)
      expect(slug.startsWith('from-')).toBe(false)
    }
  })

  test('has unique SEO metadata within required length bounds', () => {
    const titles = new Set<string>()
    const descriptions = new Set<string>()

    for (const guide of pluginMigrationGuides) {
      expect(guide.metaTitle.length).toBeGreaterThanOrEqual(30)
      expect(guide.metaTitle.length).toBeLessThanOrEqual(59)
      expect(titles.has(guide.metaTitle)).toBe(false)
      titles.add(guide.metaTitle)

      expect(guide.metaDescription.length).toBeGreaterThanOrEqual(125)
      expect(guide.metaDescription.length).toBeLessThanOrEqual(155)
      expect(descriptions.has(guide.metaDescription)).toBe(false)
      descriptions.add(guide.metaDescription)

      expect(guide.heading.length).toBeGreaterThanOrEqual(25)
      expect(guide.heading.length).toBeLessThanOrEqual(65)
      expect(guide.keywords.trim().length).toBeGreaterThan(20)
      expect(guide.eyebrow.trim().length).toBeGreaterThan(0)
      expect(guide.lead.trim().length).toBeGreaterThan(40)
    }
  })

  test('includes factual comparison rows, honest alternatives, steps, code snippets, API mapping, FAQ, and CTA', () => {
    for (const guide of pluginMigrationGuides) {
      expect(guide.competitors.length).toBeGreaterThanOrEqual(1)
      expect(guide.comparisonRows.length).toBeGreaterThanOrEqual(6)
      expect(guide.comparisonRows.length).toBeLessThanOrEqual(8)
      for (const row of guide.comparisonRows) {
        expect(row.feature.trim().length).toBeGreaterThan(0)
        expect(row.capgo.trim().length).toBeGreaterThan(0)
        expect(row.alternative.trim().length).toBeGreaterThan(0)
      }

      expect(guide.whenToKeepAlternative).toHaveLength(2)
      for (const bullet of guide.whenToKeepAlternative) {
        expect(bullet.trim().length).toBeGreaterThan(20)
      }

      expect(guide.migrationSteps.length).toBeGreaterThanOrEqual(3)
      expect(guide.migrationSteps.length).toBeLessThanOrEqual(4)
      const allStepCode = guide.migrationSteps.map((step) => step.code ?? '').join('\n')
      expect(allStepCode).toContain('bun remove ')
      expect(allStepCode).toContain(`bun add ${guide.packageName}`)
      expect(allStepCode).toContain('bunx cap sync')
      expect(allStepCode).not.toMatch(/\b(npm|npx)\b/)

      for (const step of guide.migrationSteps) {
        expect(step.name.trim().length).toBeGreaterThan(0)
        expect(step.text.trim().length).toBeGreaterThan(15)
      }

      expect(guide.beforeCode.trim().length).toBeGreaterThan(30)
      expect(guide.afterCode.trim().length).toBeGreaterThan(30)
      expect(guide.afterCode).toContain(guide.packageName)

      expect(guide.apiMapping.length).toBeGreaterThanOrEqual(3)
      for (const mapping of guide.apiMapping) {
        expect(mapping.previous.trim().length).toBeGreaterThan(0)
        expect(mapping.capgo.trim().length).toBeGreaterThan(0)
        expect(mapping.notes.trim().length).toBeGreaterThan(0)
      }

      expect(guide.faq.length).toBeGreaterThanOrEqual(4)
      expect(guide.faq.length).toBeLessThanOrEqual(5)
      for (const item of guide.faq) {
        expect(item.question.trim().endsWith('?')).toBe(true)
        expect(item.answer.trim().length).toBeGreaterThan(25)
      }

      expect(guide.nextStepCta.eyebrow.trim().length).toBeGreaterThan(0)
      expect(guide.nextStepCta.title.trim().length).toBeGreaterThan(10)
      expect(guide.nextStepCta.description.trim().length).toBeGreaterThan(30)
      expect(guide.nextStepCta.primaryLabel.trim().length).toBeGreaterThan(0)
      expect(allowedCtaPaths.has(guide.nextStepCta.primaryPath)).toBe(true)
      expect(guide.nextStepCta.secondaryLabel.trim().length).toBeGreaterThan(0)
      expect(allowedCtaPaths.has(guide.nextStepCta.secondaryPath)).toBe(true)
      expect(guide.nextStepCta.highlights.length).toBeGreaterThanOrEqual(3)
    }
  })
})
