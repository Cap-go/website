export type ExposedExperimentsMap = {
  cta?: string
}

const VALID_CTA_EXPOSED = /^r[1-9]\d?(?:_[a-z0-9]{1,12})?:(?:control|v(?:0[1-9]|[1-4]\d|50))$/

export const EXP_EXPOSED_STORAGE_KEY = 'capgo_exp_exposed'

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

export function readExposedExperimentsMap(): ExposedExperimentsMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage?.getItem(EXP_EXPOSED_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return typeof parsed.cta === 'string' && VALID_CTA_EXPOSED.test(parsed.cta) ? { cta: parsed.cta } : {}
  } catch {
    return {}
  }
}

export function buildExposedExperimentsUtmTerm(exposed: ExposedExperimentsMap = readExposedExperimentsMap()): string | undefined {
  return typeof exposed.cta === 'string' && VALID_CTA_EXPOSED.test(exposed.cta) ? `exp:cta=${exposed.cta}` : undefined
}
