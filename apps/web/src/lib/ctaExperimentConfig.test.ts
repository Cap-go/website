import { describe, expect, test } from 'bun:test'
import { DEFAULT_CTA_ROUND_CONFIG, findCtaVariant, parseCtaRoundConfig, pickCtaVariant } from './ctaExperimentConfig'

describe('ctaExperimentConfig', () => {
  test('DEFAULT_CTA_ROUND_CONFIG passes strict schema validation', () => {
    const parsed = parseCtaRoundConfig(JSON.stringify(DEFAULT_CTA_ROUND_CONFIG))
    expect(parsed).toEqual(DEFAULT_CTA_ROUND_CONFIG)
  })

  test('pickCtaVariant is deterministic and balanced across Round 1 arms', () => {
    const counts: Record<string, number> = {}
    const total = 9000
    for (let i = 0; i < total; i++) {
      const vid = `visitor-${i}`
      const picked = pickCtaVariant(vid, DEFAULT_CTA_ROUND_CONFIG)
      expect(pickCtaVariant(vid, DEFAULT_CTA_ROUND_CONFIG).id).toBe(picked.id)
      counts[picked.id] = (counts[picked.id] ?? 0) + 1
    }
    expect(Object.keys(counts)).toHaveLength(DEFAULT_CTA_ROUND_CONFIG.variants.length)
    for (const variant of DEFAULT_CTA_ROUND_CONFIG.variants) {
      expect(counts[variant.id]).toBeGreaterThan(850)
      expect(counts[variant.id]).toBeLessThan(1150)
    }
  })

  test('pickCtaVariant respects unequal weights', () => {
    const config = parseCtaRoundConfig({
      enabled: true,
      roundId: 'r7',
      variants: [
        { id: 'control', weight: 1 },
        { id: 'v50', weight: 3, primaryLabel: 'Ship faster free' },
      ],
    })
    expect(config).not.toBeNull()
    let v50 = 0
    for (let i = 0; i < 2000; i++) {
      if (pickCtaVariant(`w-${i}`, config!).id === 'v50') v50++
    }
    expect(v50).toBeGreaterThan(1400)
    expect(v50).toBeLessThan(1600)
  })

  test('parseCtaRoundConfig rejects unsafe HTML, unknown styles, missing control, or invalid ids', () => {
    expect(parseCtaRoundConfig(null)).toBeNull()
    expect(parseCtaRoundConfig('{bad json')).toBeNull()
    expect(
      parseCtaRoundConfig({
        enabled: true,
        roundId: 'r1',
        variants: [{ id: 'v01', weight: 1 }],
      }),
    ).toBeNull()
    expect(
      parseCtaRoundConfig({
        enabled: true,
        roundId: 'r1',
        variants: [
          { id: 'control', weight: 1 },
          { id: 'v01', weight: 1, primaryLabel: '<script>alert(1)</script>' },
        ],
      }),
    ).toBeNull()
    expect(
      parseCtaRoundConfig({
        enabled: true,
        roundId: 'r1',
        variants: [
          { id: 'control', weight: 1 },
          { id: 'v01', weight: 1, style: 'arbitrary-class' },
        ],
      }),
    ).toBeNull()
    expect(
      parseCtaRoundConfig({
        enabled: true,
        roundId: 'r1',
        variants: [
          { id: 'control', weight: 1 },
          { id: 'v51', weight: 1 },
        ],
      }),
    ).toBeNull()
    expect(
      parseCtaRoundConfig({
        enabled: true,
        roundId: 'r1',
        variants: [
          { id: 'control', weight: 1 },
          { id: 'v01', weight: 1, navLabel: 'This nav label is way too long for the sticky header' },
        ],
      }),
    ).toBeNull()
  })

  test('findCtaVariant looks up valid variant ids safely', () => {
    expect(findCtaVariant(DEFAULT_CTA_ROUND_CONFIG, 'v03')?.id).toBe('v03')
    expect(findCtaVariant(DEFAULT_CTA_ROUND_CONFIG, 'control')?.id).toBe('control')
    expect(findCtaVariant(DEFAULT_CTA_ROUND_CONFIG, 'v99')).toBeUndefined()
    expect(findCtaVariant(DEFAULT_CTA_ROUND_CONFIG, '"><script>')).toBeUndefined()
  })
})
