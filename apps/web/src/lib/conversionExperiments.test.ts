import { describe, expect, test } from 'bun:test'
import { getPasswordRequirementErrors } from '../services/registration'
import {
  buildExposedExperimentsUtmTerm,
  computeExperimentVariant,
  EXP_EXPOSED_STORAGE_KEY,
  fnv1aFraction,
  generateCompliantStrongPassword,
  readExposedExperimentsMap,
  REG_EXP_PASSWORD_ASSIST,
  REG_EXP_TOOLS_CTA,
} from './conversionExperiments'

describe('conversionExperiments', () => {
  test('fnv1aFraction and computeExperimentVariant are deterministic and orthogonal across active experiments', () => {
    const vid = '550e8400-e29b-41d4-a716-446655440000'
    expect(fnv1aFraction(`${REG_EXP_TOOLS_CTA}:${vid}`)).toBe(fnv1aFraction(`${REG_EXP_TOOLS_CTA}:${vid}`))
    expect(fnv1aFraction(`${REG_EXP_TOOLS_CTA}:${vid}`)).not.toBe(fnv1aFraction(`${REG_EXP_PASSWORD_ASSIST}:${vid}`))

    const marginal = { r1: 0, r3: 0 }
    const joint = new Map<string, number>()
    for (let i = 0; i < 1000; i++) {
      const v = `visitor-${i}`
      const a1 = computeExperimentVariant(v, REG_EXP_TOOLS_CTA)
      const a3 = computeExperimentVariant(v, REG_EXP_PASSWORD_ASSIST)
      expect(computeExperimentVariant(v, REG_EXP_TOOLS_CTA)).toBe(a1)
      expect(computeExperimentVariant(v, REG_EXP_PASSWORD_ASSIST)).toBe(a3)
      if (a1 === 'treatment') marginal.r1++
      if (a3 === 'treatment') marginal.r3++
      const bucket = `${a1[0]}${a3[0]}`
      joint.set(bucket, (joint.get(bucket) ?? 0) + 1)
    }

    for (const count of [marginal.r1, marginal.r3]) {
      expect(count).toBeGreaterThan(430)
      expect(count).toBeLessThan(570)
    }
    expect(joint.size).toBe(4)
    for (const count of joint.values()) {
      expect(count).toBeGreaterThan(180)
      expect(count).toBeLessThan(320)
    }
  })

  test('buildExposedExperimentsUtmTerm formats only active exposed experiments and strips retired r2 entries', () => {
    expect(buildExposedExperimentsUtmTerm({})).toBeUndefined()
    expect(buildExposedExperimentsUtmTerm({ r3: 'T', r1: 'C' })).toBe('exp:r1=C,r3=T')

    const prevWindow = (globalThis as { window?: unknown }).window
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => (key === EXP_EXPOSED_STORAGE_KEY ? JSON.stringify({ r1: 'T', r2: 'T', r3: 'C' }) : null),
      },
    }
    try {
      expect(readExposedExperimentsMap()).toEqual({ r1: 'T', r3: 'C' })
      expect(buildExposedExperimentsUtmTerm()).toBe('exp:r1=T,r3=C')
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
    }
  })

  test('generateCompliantStrongPassword always satisfies all 5 registration password rules', () => {
    for (let seed = 0; seed < 50; seed++) {
      const pwd = generateCompliantStrongPassword((buf) => {
        for (let i = 0; i < buf.length; i++) buf[i] = (seed * 31 + i * 17) & 0xff
        return buf
      })
      expect(pwd).toHaveLength(16)
      expect(getPasswordRequirementErrors(pwd)).toEqual([])
    }
  })
})
