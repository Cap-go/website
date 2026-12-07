export const REG_EXP_TOOLS_CTA = 'reg_tools_cloud_build_cta'
export const REG_EXP_HERO_PRICING = 'reg_hero_pricing_fast_start'
export const REG_EXP_PASSWORD_ASSIST = 'reg_password_instant_assist'

export type ConversionExperimentKey = typeof REG_EXP_TOOLS_CTA | typeof REG_EXP_HERO_PRICING | typeof REG_EXP_PASSWORD_ASSIST

export type ConversionExperimentVariant = 'control' | 'treatment'

export type ExperimentShortCode = 'r1' | 'r2' | 'r3'
export type ExperimentShortFlag = 'T' | 'C'
export type ExposedExperimentsMap = Partial<Record<ExperimentShortCode, ExperimentShortFlag>>

const SHORT_CODES: Record<ConversionExperimentKey, ExperimentShortCode> = {
  [REG_EXP_TOOLS_CTA]: 'r1',
  [REG_EXP_HERO_PRICING]: 'r2',
  [REG_EXP_PASSWORD_ASSIST]: 'r3',
}

export const EXP_VISITOR_STORAGE_KEY = 'capgo_exp_vid'
export const EXP_EXPOSED_STORAGE_KEY = 'capgo_exp_exposed'
const EXP_COOKIE_MAX_AGE = 90 * 24 * 60 * 60
const SAFE_VID = /^[\w-]{8,64}$/

export function fnv1aFraction(seed: string): number {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.codePointAt(i) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  hash = Math.imul(hash, 0xc2b2ae35)
  hash ^= hash >>> 16
  return (hash >>> 0) / 4294967296
}

export function computeExperimentVariant(visitorId: string, experimentKey: ConversionExperimentKey, treatmentPercent = 50): ConversionExperimentVariant {
  return fnv1aFraction(`${experimentKey}:${visitorId}`) * 100 < treatmentPercent ? 'treatment' : 'control'
}

function readCookieValue(cookieHeader: string, name: string): string | undefined {
  const prefix = `${name}=`
  for (const rawPart of cookieHeader.split(';')) {
    const part = rawPart.trim()
    if (part.startsWith(prefix)) {
      const val = decodeURIComponent(part.slice(prefix.length))
      if (SAFE_VID.test(val)) return val
    }
  }
  return undefined
}

export function getOrCreateExperimentVisitorId(): string {
  if (typeof window === 'undefined') return 'server-render-placeholder'
  try {
    const fromCookie = readCookieValue(document.cookie || '', EXP_VISITOR_STORAGE_KEY)
    if (fromCookie) {
      try {
        window.localStorage?.setItem(EXP_VISITOR_STORAGE_KEY, fromCookie)
      } catch {}
      return fromCookie
    }
  } catch {}

  try {
    const stored = window.localStorage?.getItem(EXP_VISITOR_STORAGE_KEY)
    if (stored && SAFE_VID.test(stored)) {
      persistVisitorCookie(stored)
      return stored
    }
  } catch {}

  const created = createVisitorId()
  try {
    window.localStorage?.setItem(EXP_VISITOR_STORAGE_KEY, created)
  } catch {}
  persistVisitorCookie(created)
  return created
}

function createVisitorId(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = crypto.getRandomValues(new Uint8Array(16))
      return `vid_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`
    }
  }
  return `vid_${Date.now().toString(36)}_fallback`
}

function persistVisitorCookie(visitorId: string): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  try {
    const secure = window.location?.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${EXP_VISITOR_STORAGE_KEY}=${encodeURIComponent(visitorId)}; Path=/; Max-Age=${EXP_COOKIE_MAX_AGE}; SameSite=Lax${secure}`
  } catch {}
}

const ORDERED_SHORT_CODES: readonly ExperimentShortCode[] = ['r1', 'r2', 'r3']

export function readExposedExperimentsMap(): ExposedExperimentsMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage?.getItem(EXP_EXPOSED_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const result: ExposedExperimentsMap = {}
    for (const code of ORDERED_SHORT_CODES) {
      if (parsed[code] === 'T' || parsed[code] === 'C') result[code] = parsed[code]
    }
    return result
  } catch {
    return {}
  }
}

export function buildExposedExperimentsUtmTerm(exposed: ExposedExperimentsMap = readExposedExperimentsMap()): string | undefined {
  const parts: string[] = []
  for (const code of ORDERED_SHORT_CODES) {
    const val = exposed[code]
    if (val === 'T' || val === 'C') parts.push(`${code}=${val}`)
  }
  return parts.length > 0 ? `exp:${parts.join(',')}` : undefined
}

export function exposeConversionExperiment(experimentKey: ConversionExperimentKey): ConversionExperimentVariant {
  if (typeof window === 'undefined') return 'control'
  // Support deterministic QA / preview override via ?exp_override=treatment|control
  try {
    const override = new URLSearchParams(window.location.search).get('exp_override')
    if (override === 'treatment' || override === 'control') {
      recordExposure(experimentKey, override)
      return override
    }
  } catch {}

  const vid = getOrCreateExperimentVisitorId()
  const variant = computeExperimentVariant(vid, experimentKey)
  recordExposure(experimentKey, variant)
  return variant
}

function recordExposure(experimentKey: ConversionExperimentKey, variant: ConversionExperimentVariant): void {
  const shortCode = SHORT_CODES[experimentKey]
  try {
    const current = readExposedExperimentsMap()
    current[shortCode] = variant === 'treatment' ? 'T' : 'C'
    window.localStorage?.setItem(EXP_EXPOSED_STORAGE_KEY, JSON.stringify(current))
  } catch {}

  try {
    const ph = (window as any).posthog
    if (ph) {
      ph.register?.({ [`$feature/${experimentKey}`]: variant })
      const sessionKey = `capgo_exp_ph:${experimentKey}:${variant}`
      let alreadySent = false
      try {
        alreadySent = window.sessionStorage?.getItem(sessionKey) === '1'
        window.sessionStorage?.setItem(sessionKey, '1')
      } catch {}
      if (!alreadySent) {
        ph.capture?.('$feature_flag_called', {
          $feature_flag: experimentKey,
          $feature_flag_response: variant,
        })
      }
    }
  } catch {}
}

const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGITS = '23456789'
const SPECIAL = '!@#$%^&*_-+=?'
const ALL_CHARS = LOWER + UPPER + DIGITS + SPECIAL

export function generateCompliantStrongPassword(fillRandomBytes: (buf: Uint8Array) => Uint8Array = (buf) => crypto.getRandomValues(buf)): string {
  const bytes = fillRandomBytes(new Uint8Array(20))
  const chars = [LOWER[bytes[0]! % LOWER.length]!, UPPER[bytes[1]! % UPPER.length]!, DIGITS[bytes[2]! % DIGITS.length]!, SPECIAL[bytes[3]! % SPECIAL.length]!]
  for (let i = 4; i < 16; i++) {
    chars.push(ALL_CHARS[bytes[i]! % ALL_CHARS.length]!)
  }
  // Fisher-Yates shuffle using remaining random bytes
  for (let i = chars.length - 1; i > 0; i--) {
    const swapIdx = bytes[16 + (i % 4)]! % (i + 1)
    const tmp = chars[i]!
    chars[i] = chars[swapIdx]!
    chars[swapIdx] = tmp
  }
  return chars.join('')
}

export const PREFILL_EMAIL_SESSION_KEY = 'capgo_prefill_email'
export const SELECTED_PLAN_SESSION_KEY = 'capgo_selected_plan'

export type PlanBillingInterval = 'yearly' | 'monthly'

export interface SelectedPlanContext {
  plan: string
  billing: PlanBillingInterval
}

export function savePrefillEmailForRegister(email: string): void {
  const trimmed = email.trim()
  if (!trimmed || trimmed.length > 320) return
  try {
    window.sessionStorage?.setItem(PREFILL_EMAIL_SESSION_KEY, trimmed)
  } catch {}
}

export function saveSelectedPlanForRegister(selection: SelectedPlanContext): void {
  try {
    window.sessionStorage?.setItem(SELECTED_PLAN_SESSION_KEY, JSON.stringify(selection))
  } catch {}
}
