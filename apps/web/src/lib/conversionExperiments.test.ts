import { describe, expect, test } from 'bun:test'
import { buildExposedExperimentsUtmTerm, computeExperimentVariant, EXP_EXPOSED_STORAGE_KEY, readExposedExperimentsMap, REG_EXP_TOOLS_CTA } from './conversionExperiments'

describe('conversionExperiments', () => {
  test('the tools experiment stays deterministic and balanced', () => {
    let treatments = 0
    for (let i = 0; i < 1000; i++) {
      const visitor = `visitor-${i}`
      const variant = computeExperimentVariant(visitor, REG_EXP_TOOLS_CTA)
      expect(computeExperimentVariant(visitor, REG_EXP_TOOLS_CTA)).toBe(variant)
      if (variant === 'treatment') treatments++
    }
    expect(treatments).toBeGreaterThan(430)
    expect(treatments).toBeLessThan(570)
  })

  test('buildExposedExperimentsUtmTerm formats active exposed experiments including cta and strips retired r2 and r3 entries', () => {
    expect(buildExposedExperimentsUtmTerm({})).toBeUndefined()
    expect(buildExposedExperimentsUtmTerm({ r1: 'C' })).toBe('exp:r1=C')
    expect(buildExposedExperimentsUtmTerm({ cta: 'r1:v03' })).toBe('exp:cta=r1:v03')
    expect(buildExposedExperimentsUtmTerm({ r1: 'T', cta: 'r1:control' })).toBe('exp:r1=T,cta=r1:control')
    expect(buildExposedExperimentsUtmTerm({ cta: 'bad-value' })).toBeUndefined()

    const prevWindow = (globalThis as { window?: unknown }).window
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => (key === EXP_EXPOSED_STORAGE_KEY ? JSON.stringify({ r1: 'T', r2: 'T', r3: 'C', cta: 'r1:v05' }) : null),
      },
    }
    try {
      expect(readExposedExperimentsMap()).toEqual({ r1: 'T', cta: 'r1:v05' })
      expect(buildExposedExperimentsUtmTerm()).toBe('exp:r1=T,cta=r1:v05')
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
    }
  })
})
