import { describe, expect, test } from 'bun:test'
import { buildExposedExperimentsUtmTerm, EXP_EXPOSED_STORAGE_KEY, readExposedExperimentsMap } from './conversionExperiments'

describe('conversionExperiments', () => {
  test('buildExposedExperimentsUtmTerm formats CTA rounds and ignores retired registration flags', () => {
    expect(buildExposedExperimentsUtmTerm({})).toBeUndefined()
    expect(buildExposedExperimentsUtmTerm({ cta: 'r1:control' })).toBe('exp:cta=r1:control')
    expect(buildExposedExperimentsUtmTerm({ cta: 'r1:v03' })).toBe('exp:cta=r1:v03')
    expect(buildExposedExperimentsUtmTerm({ cta: 'bad-value' })).toBeUndefined()

    const prevWindow = (globalThis as { window?: unknown }).window
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => (key === EXP_EXPOSED_STORAGE_KEY ? JSON.stringify({ r1: 'T', r2: 'T', r3: 'C', cta: 'r1:v05' }) : null),
      },
    }
    try {
      expect(readExposedExperimentsMap()).toEqual({ cta: 'r1:v05' })
      expect(buildExposedExperimentsUtmTerm()).toBe('exp:cta=r1:v05')
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
    }
  })
})
