import { describe, expect, test } from 'bun:test'
import { getPasswordRequirementErrors } from '../services/registration'
import {
  buildExposedExperimentsUtmTerm,
  computeExperimentVariant,
  fnv1aFraction,
  generateCompliantStrongPassword,
  REG_EXP_HERO_PRICING,
  REG_EXP_PASSWORD_ASSIST,
  REG_EXP_TOOLS_CTA,
} from './conversionExperiments'

describe('conversionExperiments', () => {
  test('fnv1aFraction and computeExperimentVariant are deterministic and orthogonal across experiments', () => {
    const vid = '550e8400-e29b-41d4-a716-446655440000'
    expect(fnv1aFraction(`${REG_EXP_TOOLS_CTA}:${vid}`)).toBe(fnv1aFraction(`${REG_EXP_TOOLS_CTA}:${vid}`))
    expect(fnv1aFraction(`${REG_EXP_TOOLS_CTA}:${vid}`)).not.toBe(fnv1aFraction(`${REG_EXP_HERO_PRICING}:${vid}`))

    let treatments = 0
    for (let i = 0; i < 1000; i++) {
      if (computeExperimentVariant(`visitor-${i}`, REG_EXP_PASSWORD_ASSIST) === 'treatment') treatments++
    }
    expect(treatments).toBeGreaterThan(430)
    expect(treatments).toBeLessThan(570)
  })

  test('buildExposedExperimentsUtmTerm formats only exposed experiments in canonical order', () => {
    expect(buildExposedExperimentsUtmTerm({})).toBeUndefined()
    expect(buildExposedExperimentsUtmTerm({ r3: 'T', r1: 'C' })).toBe('exp:r1=C,r3=T')
    expect(buildExposedExperimentsUtmTerm({ r1: 'T', r2: 'T', r3: 'C' })).toBe('exp:r1=T,r2=T,r3=C')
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
