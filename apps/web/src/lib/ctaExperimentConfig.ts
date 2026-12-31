import { fnv1aFraction } from './conversionExperiments'

export const CTA_EXP_REMOTE_CONFIG_KEY = 'cta_reg_evolution_config'
export const CTA_EXP_TRACKING_FLAG = 'cta_reg_experiment'
export const CTA_EXP_ROUND_META = 'capgo-cta-round'
export const CTA_EXP_VARIANT_META = 'capgo-cta-variant'
export const CTA_EXP_STATUS_META = 'capgo-cta-status'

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

const VALID_ROUND_ID = /^r[1-9]\d?(?:_[a-z0-9]{1,12})?$/
const VALID_VARIANT_ID = /^(?:control|v(?:0[1-9]|[1-4]\d|50))$/
const STYLE_SET = new Set<string>(CTA_STYLE_PRESETS)
// Reject control characters and angle brackets so remote strings stay strictly plain text.
// eslint-disable-next-line no-control-regex
const UNSAFE_TEXT = /[\u0000-\u001f\u007f<>]/

const TEXT_FIELD_LIMITS: ReadonlyArray<readonly ['primaryLabel' | 'navLabel' | 'pricingLabel' | 'registerLabel' | 'note', number]> = [
  ['primaryLabel', 48],
  ['navLabel', 28],
  ['pricingLabel', 36],
  ['registerLabel', 36],
  ['note', 96],
]

function sanitizeText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLength || UNSAFE_TEXT.test(trimmed)) return undefined
  return trimmed
}

function parseStylePreset(raw: unknown): CtaStylePreset | null {
  if (raw === undefined) return 'default'
  if (typeof raw === 'string' && STYLE_SET.has(raw)) return raw as CtaStylePreset
  return null
}

function parseVariantEntry(item: unknown): CtaVariant | null {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null
  const rec = item as Record<string, unknown>
  if (!isValidCtaVariantId(rec.id)) return null
  if (typeof rec.weight !== 'number' || !Number.isFinite(rec.weight) || rec.weight <= 0 || rec.weight > 1000) return null

  const style = parseStylePreset(rec.style)
  if (style === null) return null

  const variant: CtaVariant = {
    id: rec.id,
    weight: rec.weight,
    ...(style === 'default' ? {} : { style }),
  }

  for (const [key, limit] of TEXT_FIELD_LIMITS) {
    if (rec[key] === undefined) continue
    const clean = sanitizeText(rec[key], limit)
    if (!clean) return null
    variant[key] = clean
  }
  return variant
}

function normalizeCandidate(raw: unknown): Record<string, unknown> | null {
  let candidate = raw
  if (typeof candidate === 'string') {
    try {
      candidate = JSON.parse(candidate)
    } catch {
      return null
    }
  }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null
  return candidate as Record<string, unknown>
}

export function isValidCtaRoundId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ROUND_ID.test(value)
}

export function isValidCtaVariantId(value: unknown): value is string {
  return typeof value === 'string' && VALID_VARIANT_ID.test(value)
}

export function parseCtaRoundConfig(raw: unknown): CtaRoundConfig | null {
  const obj = normalizeCandidate(raw)
  if (!obj || typeof obj.enabled !== 'boolean' || !isValidCtaRoundId(obj.roundId)) return null
  if (!Array.isArray(obj.variants) || obj.variants.length === 0 || obj.variants.length > 14) return null

  const seen = new Set<string>()
  const variants: CtaVariant[] = []
  for (const item of obj.variants) {
    const parsed = parseVariantEntry(item)
    if (!parsed || seen.has(parsed.id)) return null
    seen.add(parsed.id)
    variants.push(parsed)
  }

  if (!seen.has('control')) return null
  return { enabled: obj.enabled, roundId: obj.roundId, variants }
}

export function pickCtaVariant(visitorId: string, config: CtaRoundConfig): CtaVariant {
  const totalWeight = config.variants.reduce((sum, v) => sum + v.weight, 0)
  const roll = fnv1aFraction(`cta_exp:${config.roundId}:${visitorId}`) * totalWeight
  let acc = 0
  for (const variant of config.variants) {
    acc += variant.weight
    if (roll < acc) return variant
  }
  return config.variants.at(-1)!
}

export function findCtaVariant(config: CtaRoundConfig, variantId: string | null | undefined): CtaVariant | undefined {
  if (!isValidCtaVariantId(variantId)) return undefined
  return config.variants.find((variant) => variant.id === variantId)
}

function makeVariant(id: string, primaryLabel: string, navLabel: string, pricingLabel: string, registerLabel: string, note: string, style: CtaStylePreset): CtaVariant {
  return { id, weight: 1, primaryLabel, navLabel, pricingLabel, registerLabel, note, style }
}

/**
 * Round 1 baseline exploration config (8 orthogonal conversion levers + control anchor).
 * Used for local Astro dev fallback (`import.meta.env.DEV`) and unit tests; production Worker
 * loads the active round from PostHog remote config and fails closed on cold-cache fetch failure.
 */
export const DEFAULT_CTA_ROUND_CONFIG: CtaRoundConfig = {
  enabled: true,
  roundId: 'r1',
  variants: [
    { id: 'control', weight: 1 },
    makeVariant(
      'v01',
      'Ship your first update free',
      'Ship free',
      'Start shipping free',
      'Create free account',
      'Live in 5 minutes · 14-day free trial · No credit card',
      'blue-arrow',
    ),
    makeVariant(
      'v02',
      'Skip App Store review — Try free',
      'Skip store review',
      'Skip store review free',
      'Start shipping now',
      'Push instant OTA fixes · 14-day free trial · No card needed',
      'blue-arrow',
    ),
    makeVariant('v03', 'Try free — No credit card', 'Try free', 'Try free · No card', 'Start 14-day free trial', 'Full 14-day access · Cancel or walk away anytime', 'emerald'),
    makeVariant('v04', 'Connect your app free', 'Connect app', 'Connect your app free', 'Connect my app', 'One command setup · 14-day free trial · No credit card', 'cyan-glow'),
    makeVariant(
      'v05',
      'Join 9,400+ mobile teams',
      'Join 9,400+ teams',
      'Join 9,400+ teams free',
      'Create my free account',
      'Trusted on 90M+ devices · 14-day free trial · No card',
      'blue-arrow',
    ),
    makeVariant(
      'v06',
      'Build & update apps free',
      'Build & ship free',
      'Start building free',
      'Start building free',
      'OTA updates + cloud iOS/Android builds · No Mac, no card',
      'indigo-gradient',
    ),
    { id: 'v07', weight: 1, style: 'high-contrast-white' },
    makeVariant(
      'v08',
      'Start free with AI or CLI',
      'Start with AI/CLI',
      'Start free with AI or CLI',
      'Create free account',
      'Set up with Claude/Cursor or 1 CLI command · 14-day trial',
      'emerald',
    ),
  ],
}
