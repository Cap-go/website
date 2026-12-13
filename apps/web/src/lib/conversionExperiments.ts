export const REG_EXP_TOOLS_CTA = 'reg_tools_cloud_build_cta'

export type ConversionExperimentKey = typeof REG_EXP_TOOLS_CTA

export type ConversionExperimentVariant = 'control' | 'treatment'

export type ExperimentShortCode = 'r1' | 'cta'
export type ExperimentShortFlag = 'T' | 'C'
export type ExposedExperimentsMap = {
  r1?: ExperimentShortFlag
  cta?: string
}

const VALID_CTA_EXPOSED = /^r[1-9][0-9]?(?:_[a-z0-9]{1,12})?:(?:control|v(?:0[1-9]|[1-4][0-9]|50))$/

const SHORT_CODES: Record<ConversionExperimentKey, 'r1'> = {
  [REG_EXP_TOOLS_CTA]: 'r1',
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

export function readExposedExperimentsMap(): ExposedExperimentsMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage?.getItem(EXP_EXPOSED_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const result: ExposedExperimentsMap = {}
    if (parsed.r1 === 'T' || parsed.r1 === 'C') result.r1 = parsed.r1
    if (typeof parsed.cta === 'string' && VALID_CTA_EXPOSED.test(parsed.cta)) result.cta = parsed.cta
    return result
  } catch {
    return {}
  }
}

export function buildExposedExperimentsUtmTerm(exposed: ExposedExperimentsMap = readExposedExperimentsMap()): string | undefined {
  const parts: string[] = []
  if (exposed.r1 === 'T' || exposed.r1 === 'C') parts.push(`r1=${exposed.r1}`)
  if (typeof exposed.cta === 'string' && VALID_CTA_EXPOSED.test(exposed.cta)) parts.push(`cta=${exposed.cta}`)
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
