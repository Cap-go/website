import { fnv1aFraction } from './conversionExperiments'

export const CTA_EXP_REMOTE_CONFIG_KEY = 'cta_reg_evolution_config'
export const CTA_EXP_TRACKING_FLAG = 'cta_reg_experiment'
export const CTA_EXP_ROUND_META = 'capgo-cta-round'
export const CTA_EXP_VARIANT_META = 'capgo-cta-variant'

export const CTA_STYLE_PRESETS = ['default', 'blue-arrow', 'emerald', 'cyan-glow', 'indigo-gradient', 'high-contrast-white'] as const

export type CtaStylePreset = (typeof CTA_STYLE_PRESETS)[number]

export interface CtaVariant {
  id: string
  weight: number
  primaryLabel?: string
  navLabel?: string
  pricingLabel?: string
  registerLabel?: string
  note?: string
  style?: CtaStylePreset
}

export interface CtaRoundConfig {
  enabled: boolean
  roundId: string
  variants: CtaVariant[]
}

const VALID_ROUND_ID = /^r[1-9][0-9]?(?:_[a-z0-9]{1,12})?$/
const VALID_VARIANT_ID = /^(?:control|v(?:0[1-9]|[1-4][0-9]|50))$/
const STYLE_SET = new Set<string>(CTA_STYLE_PRESETS)
// Reject control characters and angle brackets so remote strings stay strictly plain text.
// eslint-disable-next-line no-control-regex
const UNSAFE_TEXT = /[\u0000-\u001f\u007f<>]/

function sanitizeText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLength || UNSAFE_TEXT.test(trimmed)) return undefined
  return trimmed
}

export function isValidCtaRoundId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ROUND_ID.test(value)
}

export function isValidCtaVariantId(value: unknown): value is string {
  return typeof value === 'string' && VALID_VARIANT_ID.test(value)
}

export function parseCtaRoundConfig(raw: unknown): CtaRoundConfig | null {
  let candidate = raw
  if (typeof candidate === 'string') {
    try {
      candidate = JSON.parse(candidate)
    } catch {
      return null
    }
  }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null

  const obj = candidate as Record<string, unknown>
  if (typeof obj.enabled !== 'boolean') return null
  if (!isValidCtaRoundId(obj.roundId)) return null
  if (!Array.isArray(obj.variants) || obj.variants.length === 0 || obj.variants.length > 14) return null

  const seen = new Set<string>()
  const variants: CtaVariant[] = []
  let hasControl = false

  for (const item of obj.variants) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null
    const rec = item as Record<string, unknown>
    if (!isValidCtaVariantId(rec.id) || seen.has(rec.id)) return null
    if (typeof rec.weight !== 'number' || !Number.isFinite(rec.weight) || rec.weight <= 0 || rec.weight > 1000) return null

    const style = rec.style === undefined ? 'default' : typeof rec.style === 'string' && STYLE_SET.has(rec.style) ? (rec.style as CtaStylePreset) : null
    if (style === null) return null

    const variant: CtaVariant = {
      id: rec.id,
      weight: rec.weight,
      ...(style !== 'default' ? { style } : {}),
    }

    const fieldLimits: Array<['primaryLabel' | 'navLabel' | 'pricingLabel' | 'registerLabel' | 'note', number]> = [
      ['primaryLabel', 48],
      ['navLabel', 28],
      ['pricingLabel', 36],
      ['registerLabel', 36],
      ['note', 96],
    ]
    for (const [key, limit] of fieldLimits) {
      if (rec[key] !== undefined) {
        const clean = sanitizeText(rec[key], limit)
        if (!clean) return null
        variant[key] = clean
      }
    }

    if (rec.id === 'control') hasControl = true
    seen.add(rec.id)
    variants.push(variant)
  }

  if (!hasControl) return null
  return {
    enabled: obj.enabled,
    roundId: obj.roundId,
    variants,
  }
}

export function pickCtaVariant(visitorId: string, config: CtaRoundConfig): CtaVariant {
  const totalWeight = config.variants.reduce((sum, v) => sum + v.weight, 0)
  const roll = fnv1aFraction(`cta_exp:${config.roundId}:${visitorId}`) * totalWeight
  let acc = 0
  for (const variant of config.variants) {
    acc += variant.weight
    if (roll < acc) return variant
  }
  return config.variants[config.variants.length - 1]
}

export function findCtaVariant(config: CtaRoundConfig, variantId: string | null | undefined): CtaVariant | undefined {
  if (!isValidCtaVariantId(variantId)) return undefined
  return config.variants.find((variant) => variant.id === variantId)
}

/**
 * Round 1 baseline exploration config (8 orthogonal conversion levers + control anchor).
 * Used as the immediate fallback when PostHog remote config is unavailable or cold.
 */
export const DEFAULT_CTA_ROUND_CONFIG: CtaRoundConfig = {
  enabled: true,
  roundId: 'r1',
  variants: [
    { id: 'control', weight: 1 },
    {
      id: 'v01',
      weight: 1,
      primaryLabel: 'Ship your first update free',
      navLabel: 'Ship free',
      pricingLabel: 'Start shipping free',
      registerLabel: 'Create free account',
      note: 'Live in 5 minutes · 14-day free trial · No credit card',
      style: 'blue-arrow',
    },
    {
      id: 'v02',
      weight: 1,
      primaryLabel: 'Skip App Store review — Try free',
      navLabel: 'Skip store review',
      pricingLabel: 'Skip store review free',
      registerLabel: 'Start shipping now',
      note: 'Push instant OTA fixes · 14-day free trial · No card needed',
      style: 'blue-arrow',
    },
    {
      id: 'v03',
      weight: 1,
      primaryLabel: 'Try free — No credit card',
      navLabel: 'Try free',
      pricingLabel: 'Try free · No card',
      registerLabel: 'Start 14-day free trial',
      note: 'Full 14-day access · Cancel or walk away anytime',
      style: 'emerald',
    },
    {
      id: 'v04',
      weight: 1,
      primaryLabel: 'Connect your app free',
      navLabel: 'Connect app',
      pricingLabel: 'Connect your app free',
      registerLabel: 'Connect my app',
      note: 'One command setup · 14-day free trial · No credit card',
      style: 'cyan-glow',
    },
    {
      id: 'v05',
      weight: 1,
      primaryLabel: 'Join 9,400+ mobile teams',
      navLabel: 'Join 9,400+ teams',
      pricingLabel: 'Join 9,400+ teams free',
      registerLabel: 'Create my free account',
      note: 'Trusted on 90M+ devices · 14-day free trial · No card',
      style: 'blue-arrow',
    },
    {
      id: 'v06',
      weight: 1,
      primaryLabel: 'Build & update apps free',
      navLabel: 'Build & ship free',
      pricingLabel: 'Start building free',
      registerLabel: 'Start building free',
      note: 'OTA updates + cloud iOS/Android builds · No Mac, no card',
      style: 'indigo-gradient',
    },
    {
      id: 'v07',
      weight: 1,
      style: 'high-contrast-white',
    },
    {
      id: 'v08',
      weight: 1,
      primaryLabel: 'Start free with AI or CLI',
      navLabel: 'Start with AI/CLI',
      pricingLabel: 'Start free with AI or CLI',
      registerLabel: 'Create free account',
      note: 'Set up with Claude/Cursor or 1 CLI command · 14-day trial',
      style: 'emerald',
    },
  ],
}
