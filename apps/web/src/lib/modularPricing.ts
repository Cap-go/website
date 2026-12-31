import { isTranslationRegisterPath } from '../../../shared/translationQueryParams'

export const PRICING_EXP_FLAG_KEY = 'pricing-decoupled-web-exp' as const
export const PRICING_EXP_META_NAME = 'capgo-pricing-exp-variant' as const
export const PRICING_EXP_STATUS_META_NAME = 'capgo-pricing-exp-status' as const
export const PRICING_EXP_QUERY_PARAM = 'pricing_exp' as const
export const MODULAR_SELECTION_STORAGE_KEY = 'capgo_modular_pricing_selection' as const
export const MODULAR_LOCALE_SWITCH_STORAGE_KEY = 'capgo_modular_pricing_locale_switch' as const
export const MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY = 'capgo_modular_pricing_register_path' as const
export const MODULAR_LOCALE_SWITCH_TTL_MS = 60 * 1000
export const MODULAR_SELECTION_COOKIE_NAME = 'capgo_modular_pricing_selection' as const
/** Long enough for a sign-in detour through the console, short enough not to reach an unrelated signup. */
export const MODULAR_SELECTION_MAX_AGE_SECONDS = 30 * 60
export const MODULAR_SELECTION_TTL_MS = MODULAR_SELECTION_MAX_AGE_SECONDS * 1000

export const PRICING_EXP_VARIANTS = ['control', 'modular_pricing'] as const
export type PricingExpVariant = (typeof PRICING_EXP_VARIANTS)[number]

export type BillingInterval = 'monthly' | 'yearly'

export type UsageScaleId = 'payg' | 'starter' | 'growth' | 'scale' | 'hyper'

export type ModularAddonId =
  | 'custom_domain'
  | 'device_channels'
  | 'serving_regions'
  | 'build_speed'
  | 'sso_rbac_audit'
  | 'compliance_legal'
  | 'managed_byoc'
  | 'sla_slack_selfhost'

export type ModularBundleId = 'security_delivery' | 'enterprise_all_in'

export interface ModularUsageScale {
  readonly id: UsageScaleId
  readonly name: string
  readonly shortLabel: string
  readonly planAlias: string
  readonly mauLabel: string
  readonly monthlyPrice: number
  readonly yearlyPrice: number
  readonly badge?: string
}

export interface ModularAddon {
  readonly id: ModularAddonId
  readonly name: string
  readonly shortName: string
  readonly category: 'delivery' | 'security' | 'enterprise'
  readonly description: string
  readonly monthlyPrice: number
  readonly inSecurityDeliveryBundle: boolean
  readonly demoRecommended: boolean
}

export interface ModularBundle {
  readonly id: ModularBundleId
  readonly name: string
  readonly monthlyPrice: number
  readonly includedAddonIds: readonly ModularAddonId[]
}

export const MODULAR_USAGE_SCALES: readonly ModularUsageScale[] = [
  {
    id: 'payg',
    name: 'PAYG',
    shortLabel: 'PAYG',
    planAlias: 'Pay as you go',
    mauLabel: 'Prepaid credits',
    monthlyPrice: 0,
    yearlyPrice: 0,
  },
  {
    id: 'starter',
    name: 'Starter 2K',
    shortLabel: 'Starter 2K',
    planAlias: 'Solo',
    mauLabel: '2K MAU',
    monthlyPrice: 14,
    yearlyPrice: 140,
    badge: 'PPP eligible',
  },
  {
    id: 'growth',
    name: 'Growth 10K',
    shortLabel: 'Growth 10K',
    planAlias: 'Maker',
    mauLabel: '10K MAU',
    monthlyPrice: 39,
    yearlyPrice: 396,
  },
  {
    id: 'scale',
    name: 'Scale 100K',
    shortLabel: 'Scale 100K',
    planAlias: 'Team',
    mauLabel: '100K MAU',
    monthlyPrice: 99,
    yearlyPrice: 998,
    badge: 'Popular',
  },
  {
    id: 'hyper',
    name: 'Hyper 1M',
    shortLabel: 'Hyper 1M',
    planAlias: 'Enterprise',
    mauLabel: '1M MAU',
    monthlyPrice: 249,
    yearlyPrice: 2490,
  },
] as const

export const MODULAR_ADDONS: readonly ModularAddon[] = [
  {
    id: 'custom_domain',
    name: 'Custom Domain',
    shortName: 'Custom Domain',
    category: 'delivery',
    description: 'Serve OTA bundles and updater API traffic from your own branded domain.',
    monthlyPrice: 19,
    inSecurityDeliveryBundle: true,
    demoRecommended: false,
  },
  {
    id: 'device_channels',
    name: 'Per-Device Channels (channel_self)',
    shortName: 'Per-Device Channels',
    category: 'delivery',
    description: 'Let QA testers and beta cohorts switch channels directly on-device.',
    monthlyPrice: 19,
    inSecurityDeliveryBundle: true,
    demoRecommended: false,
  },
  {
    id: 'serving_regions',
    name: 'Serving Regions & Geo-Fencing',
    shortName: 'Serving Regions',
    category: 'delivery',
    description: 'Pin update storage and edge delivery to EU, US, or regional boundaries.',
    monthlyPrice: 29,
    inSecurityDeliveryBundle: true,
    demoRecommended: false,
  },
  {
    id: 'build_speed',
    name: 'Build Speed (+2 Concurrency)',
    shortName: 'Build Speed (+2)',
    category: 'delivery',
    description: 'Add +2 parallel native iOS & Android cloud build slots for faster CI/CD.',
    monthlyPrice: 29,
    inSecurityDeliveryBundle: false,
    demoRecommended: false,
  },
  {
    id: 'sso_rbac_audit',
    name: 'SSO, Custom RBAC & Audit Logs',
    shortName: 'SSO, RBAC & Audit',
    category: 'security',
    description: 'SAML/OIDC single sign-on, granular role permissions, and exportable audit logs.',
    monthlyPrice: 99,
    inSecurityDeliveryBundle: true,
    demoRecommended: false,
  },
  {
    id: 'compliance_legal',
    name: 'Compliance & Legal (SOC 2 / MSA)',
    shortName: 'Compliance & Legal',
    category: 'security',
    description: 'SOC 2 Type II & ISO 27001 pack, security questionnaires, DPA, and custom MSA.',
    monthlyPrice: 99,
    inSecurityDeliveryBundle: true,
    demoRecommended: true,
  },
  {
    id: 'managed_byoc',
    name: 'Managed BYOC (Own S3/R2 + Stats DB)',
    shortName: 'Managed BYOC',
    category: 'enterprise',
    description: 'Store bundles in your own S3/R2 bucket and telemetry in your own database.',
    monthlyPrice: 149,
    inSecurityDeliveryBundle: false,
    demoRecommended: true,
  },
  {
    id: 'sla_slack_selfhost',
    name: 'SLA, Dedicated Slack & Self-Host',
    shortName: 'SLA, Slack & Self-Host',
    category: 'enterprise',
    description: '99.9% uptime SLA, private Slack/Teams channel with engineers, and self-hosting.',
    monthlyPrice: 249,
    inSecurityDeliveryBundle: false,
    demoRecommended: true,
  },
] as const

export const SECURITY_DELIVERY_BUNDLE: ModularBundle = {
  id: 'security_delivery',
  name: 'Security & Delivery Bundle',
  monthlyPrice: 149,
  includedAddonIds: MODULAR_ADDONS.filter((addon) => addon.inSecurityDeliveryBundle).map((addon) => addon.id),
}

export const ENTERPRISE_ALL_IN_BUNDLE: ModularBundle = {
  id: 'enterprise_all_in',
  name: 'Enterprise All-In Bundle',
  monthlyPrice: 399,
  includedAddonIds: MODULAR_ADDONS.map((addon) => addon.id),
}

const SCALE_MAP = new Map<UsageScaleId, ModularUsageScale>(MODULAR_USAGE_SCALES.map((scale) => [scale.id, scale]))
const ADDON_MAP = new Map<ModularAddonId, ModularAddon>(MODULAR_ADDONS.map((addon) => [addon.id, addon]))
const ADDON_ORDER = new Map<ModularAddonId, number>(MODULAR_ADDONS.map((addon, index) => [addon.id, index]))

export function isPricingExpVariant(value: unknown): value is PricingExpVariant {
  return value === 'control' || value === 'modular_pricing'
}

export function parsePricingExpOverride(search: string | URLSearchParams | null | undefined): PricingExpVariant | undefined {
  if (!search) return undefined
  // URLSearchParams already ignores a leading '?'.
  const params = typeof search === 'string' ? new URLSearchParams(search) : search
  const raw = params.get(PRICING_EXP_QUERY_PARAM)?.trim()
  return isPricingExpVariant(raw) ? raw : undefined
}

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === 'monthly' || value === 'yearly'
}

export function isUsageScaleId(value: unknown): value is UsageScaleId {
  return typeof value === 'string' && SCALE_MAP.has(value as UsageScaleId)
}

export function isModularAddonId(value: unknown): value is ModularAddonId {
  return typeof value === 'string' && ADDON_MAP.has(value as ModularAddonId)
}

export function normalizeSelectedAddons(addonIds: readonly string[]): ModularAddonId[] {
  const unique = new Set<ModularAddonId>()
  for (const id of addonIds) {
    if (isModularAddonId(id)) unique.add(id)
  }
  return [...unique].sort((a, b) => (ADDON_ORDER.get(a) ?? 0) - (ADDON_ORDER.get(b) ?? 0))
}

/** Yearly add-on & bundle pricing gives 2 months free (10x monthly per year). */
export function yearlyAnnualFromMonthly(monthlyPrice: number): number {
  return monthlyPrice * 10
}

export function yearlyMonthlyEquivalent(annualPrice: number): number {
  return Math.round(annualPrice / 12)
}

export function addonDisplayMonthlyPrice(monthlyPrice: number, billing: BillingInterval): number {
  return billing === 'yearly' ? yearlyMonthlyEquivalent(yearlyAnnualFromMonthly(monthlyPrice)) : monthlyPrice
}

export function scaleDisplayMonthlyPrice(scale: ModularUsageScale, billing: BillingInterval): number {
  return billing === 'yearly' ? yearlyMonthlyEquivalent(scale.yearlyPrice) : scale.monthlyPrice
}

export interface ModularPricingBreakdown {
  readonly scale: ModularUsageScale
  readonly billing: BillingInterval
  readonly selectedAddons: readonly ModularAddon[]
  readonly activeBundle: ModularBundle | null
  /** Add-ons billed separately alongside the active bundle (e.g. Managed BYOC alongside Security & Delivery). */
  readonly standaloneAddons: readonly ModularAddon[]
  /** Extra add-ons unlocked at $0 because the active bundle covers them even though the visitor did not click them. */
  readonly bonusIncludedAddons: readonly ModularAddon[]
  readonly scaleMonthlyUsd: number
  readonly scaleAnnualUsd: number
  readonly addonsAlaCarteMonthlyUsd: number
  readonly addonsEffectiveMonthlyUsd: number
  readonly addonsEffectiveAnnualUsd: number
  readonly bundleSavingsMonthlyUsd: number
  readonly totalMonthlyUsd: number
  readonly totalAnnualUsd: number
  readonly displayTotalPerMonthUsd: number
  readonly demoRecommended: boolean
}

export function hasDemoRecommendedAddon(addonIds: readonly string[]): boolean {
  for (const id of addonIds) {
    if (isModularAddonId(id) && ADDON_MAP.get(id)?.demoRecommended) return true
  }
  return false
}

export function calculateModularPricing(
  scaleId: UsageScaleId,
  selectedAddonIds: readonly string[],
  billing: BillingInterval = 'yearly',
): ModularPricingBreakdown {
  const scale = SCALE_MAP.get(scaleId) ?? MODULAR_USAGE_SCALES[1]
  const normalizedIds = normalizeSelectedAddons(selectedAddonIds)
  const selectedSet = new Set<ModularAddonId>(normalizedIds)
  const selectedAddons = normalizedIds.map((id) => ADDON_MAP.get(id)!)

  let secDeliveryAlaCarte = 0
  let enterpriseInfraAlaCarte = 0
  const enterpriseInfraSelected: ModularAddon[] = []

  for (const addon of selectedAddons) {
    if (addon.inSecurityDeliveryBundle) {
      secDeliveryAlaCarte += addon.monthlyPrice
    } else {
      enterpriseInfraAlaCarte += addon.monthlyPrice
      enterpriseInfraSelected.push(addon)
    }
  }

  const addonsAlaCarteMonthlyUsd = secDeliveryAlaCarte + enterpriseInfraAlaCarte
  const withSecDeliveryBundle =
    secDeliveryAlaCarte > SECURITY_DELIVERY_BUNDLE.monthlyPrice ? SECURITY_DELIVERY_BUNDLE.monthlyPrice + enterpriseInfraAlaCarte : addonsAlaCarteMonthlyUsd

  let activeBundle: ModularBundle | null = null
  let addonsEffectiveMonthlyUsd = addonsAlaCarteMonthlyUsd
  let standaloneAddons: ModularAddon[] = selectedAddons
  let bonusIncludedAddons: ModularAddon[] = []

  if (ENTERPRISE_ALL_IN_BUNDLE.monthlyPrice < withSecDeliveryBundle) {
    activeBundle = ENTERPRISE_ALL_IN_BUNDLE
    addonsEffectiveMonthlyUsd = ENTERPRISE_ALL_IN_BUNDLE.monthlyPrice
    standaloneAddons = []
    bonusIncludedAddons = MODULAR_ADDONS.filter((addon) => !selectedSet.has(addon.id))
  } else if (secDeliveryAlaCarte > SECURITY_DELIVERY_BUNDLE.monthlyPrice) {
    activeBundle = SECURITY_DELIVERY_BUNDLE
    addonsEffectiveMonthlyUsd = withSecDeliveryBundle
    standaloneAddons = enterpriseInfraSelected
    bonusIncludedAddons = MODULAR_ADDONS.filter((addon) => addon.inSecurityDeliveryBundle && !selectedSet.has(addon.id))
  }

  const bundleSavingsMonthlyUsd = Math.max(0, addonsAlaCarteMonthlyUsd - addonsEffectiveMonthlyUsd)
  const scaleMonthlyUsd = scale.monthlyPrice
  const scaleAnnualUsd = scale.yearlyPrice
  const addonsEffectiveAnnualUsd = yearlyAnnualFromMonthly(addonsEffectiveMonthlyUsd)

  const totalMonthlyUsd = scaleMonthlyUsd + addonsEffectiveMonthlyUsd
  const totalAnnualUsd = scaleAnnualUsd + addonsEffectiveAnnualUsd
  const displayTotalPerMonthUsd = billing === 'yearly' ? yearlyMonthlyEquivalent(totalAnnualUsd) : totalMonthlyUsd

  return {
    scale,
    billing,
    selectedAddons,
    activeBundle,
    standaloneAddons,
    bonusIncludedAddons,
    scaleMonthlyUsd,
    scaleAnnualUsd,
    addonsAlaCarteMonthlyUsd,
    addonsEffectiveMonthlyUsd,
    addonsEffectiveAnnualUsd,
    bundleSavingsMonthlyUsd,
    totalMonthlyUsd,
    totalAnnualUsd,
    displayTotalPerMonthUsd,
    demoRecommended: hasDemoRecommendedAddon(normalizedIds),
  }
}

export function resolveModularRegisterBasePath(initialHref: string | null | undefined, origin = 'https://capgo.app'): string {
  const trimmed = initialHref?.trim()
  if (!trimmed) return '/register/'
  try {
    const baseOrigin = origin && origin !== 'null' ? origin.trim() : 'https://capgo.app'
    const resolvedBase = new URL(baseOrigin || 'https://capgo.app')
    const parsed = new URL(trimmed, resolvedBase)
    if (parsed.origin !== resolvedBase.origin || !parsed.pathname.startsWith('/')) {
      return '/register/'
    }
    return parsed.pathname
  } catch {
    return '/register/'
  }
}

export function buildModularRegisterUrl(
  baseRegisterPath: string,
  scaleId: UsageScaleId,
  selectedAddonIds: readonly string[],
  billing?: BillingInterval,
): string {
  const normalizedBase = baseRegisterPath.trim() || '/register/'
  const normalizedAddons = normalizeSelectedAddons(selectedAddonIds)
  const isAbsolute = /^https?:\/\//i.test(normalizedBase)
  const url = new URL(normalizedBase, 'https://capgo.app')
  url.searchParams.set(PRICING_EXP_QUERY_PARAM, 'modular_pricing')
  url.searchParams.set('scale', isUsageScaleId(scaleId) ? scaleId : 'starter')
  if (normalizedAddons.length > 0) {
    url.searchParams.set('addons', normalizedAddons.join(','))
  } else {
    url.searchParams.delete('addons')
  }
  if (isBillingInterval(billing)) {
    url.searchParams.set('interval', billing)
  } else {
    url.searchParams.delete('interval')
  }
  return isAbsolute ? url.toString() : `${url.pathname}${url.search}${url.hash}`
}

export interface ModularPricingSelection {
  readonly pricing_exp: 'modular_pricing'
  readonly scale: UsageScaleId
  readonly addons: readonly ModularAddonId[]
  readonly interval?: BillingInterval
}

export interface ModularSelectionStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

export type ModularNavigationType = 'navigate' | 'reload' | 'back_forward' | 'prerender'

export interface ModularPerformanceLike {
  getEntriesByType?(type: string): ReadonlyArray<object>
}

export interface ModularSelectionStorageEnv {
  readonly sessionStorage?: ModularSelectionStorageLike | null
  readonly document?: {
    cookie: string
    referrer?: string
    querySelector?(selector: string): { getAttribute?(name: string): string | null } | null
  } | null
  readonly location?: { hostname?: string; origin?: string; pathname?: string; protocol?: string; search?: string } | null
  readonly performance?: ModularPerformanceLike | null
  readonly navigationType?: ModularNavigationType | null
  readonly now?: () => number
}

function parseAddonListInput(value: unknown): ModularAddonId[] {
  if (Array.isArray(value)) {
    return normalizeSelectedAddons(value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()))
  }
  if (typeof value === 'string') {
    return normalizeSelectedAddons(
      value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
    )
  }
  return []
}

/** A selection only counts when it comes from the modular builder: `pricing_exp=modular_pricing` plus a known scale. */
export function sanitizeModularPricingSelection(input: unknown): ModularPricingSelection | null {
  if (!input || typeof input !== 'object') return null
  const record = input as Record<string, unknown>
  const rawExp = typeof record.pricing_exp === 'string' ? record.pricing_exp.trim() : undefined
  const rawScale = typeof record.scale === 'string' ? record.scale.trim() : undefined
  const rawInterval = typeof record.interval === 'string' ? record.interval.trim() : undefined

  if (rawExp !== 'modular_pricing' || !isUsageScaleId(rawScale)) return null
  const addons = parseAddonListInput(record.addons)
  const interval = isBillingInterval(rawInterval) ? rawInterval : undefined

  return {
    pricing_exp: rawExp,
    scale: rawScale,
    addons,
    ...(interval ? { interval } : {}),
  }
}

export function parseModularPricingSelection(search: string | URLSearchParams | null | undefined): ModularPricingSelection | null {
  if (!search) return null
  // URLSearchParams already ignores a leading '?'.
  const params = typeof search === 'string' ? new URLSearchParams(search) : search
  return sanitizeModularPricingSelection({
    pricing_exp: params.get(PRICING_EXP_QUERY_PARAM) ?? undefined,
    scale: params.get('scale') ?? undefined,
    addons: params.get('addons') ?? undefined,
    interval: params.get('interval') ?? undefined,
  })
}

export function serializeModularPricingSelection(selection: ModularPricingSelection): string {
  const sanitized = sanitizeModularPricingSelection(selection)
  return sanitized ? JSON.stringify(sanitized) : ''
}

export function deserializeModularPricingSelection(raw: string | null | undefined): ModularPricingSelection | null {
  if (!raw) return null
  try {
    return sanitizeModularPricingSelection(JSON.parse(raw))
  } catch {
    return null
  }
}

function readSelectionCookie(doc: { cookie: string } | null | undefined): string | null {
  if (!doc || typeof doc.cookie !== 'string') return null
  const prefix = `${MODULAR_SELECTION_COOKIE_NAME}=`
  for (const part of doc.cookie.split(';')) {
    const trimmed = part.trim()
    if (!trimmed.startsWith(prefix)) continue
    try {
      return decodeURIComponent(trimmed.slice(prefix.length))
    } catch {
      return null
    }
  }
  return null
}

type BrowserStorageGlobals = {
  sessionStorage?: ModularSelectionStorageLike | null
  document?: ModularSelectionStorageEnv['document']
  location?: { hostname?: string; origin?: string; pathname?: string; protocol?: string; search?: string } | null
  performance?: ModularPerformanceLike | null
}

function resolveBrowserStorageEnv(env?: ModularSelectionStorageEnv): ModularSelectionStorageEnv {
  if (env) return env
  const g = globalThis as unknown as BrowserStorageGlobals
  let storage: ModularSelectionStorageLike | null = null
  try {
    storage = g.sessionStorage ?? null
  } catch {
    storage = null
  }
  return {
    sessionStorage: storage,
    document: g.document ?? null,
    location: g.location ?? null,
    performance: g.performance ?? null,
  }
}

function writeSelectionCookie(env: ModularSelectionStorageEnv, value: string, maxAge: number): void {
  try {
    if (!env.document) return
    const hostname = env.location?.hostname ?? ''
    const domain = hostname === 'capgo.app' || hostname.endsWith('.capgo.app') ? '; domain=.capgo.app' : ''
    const secure = env.location?.protocol === 'https:' ? '; secure' : ''
    env.document.cookie = `${MODULAR_SELECTION_COOKIE_NAME}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; samesite=lax${domain}${secure}`
  } catch {
    // Cookie writes may fail in restricted contexts.
  }
}

/**
 * Set in the cookie to the older session value that could be neither replaced nor removed. Tabs share the cookie, so
 * only the tab that still holds this exact value skips its session copy.
 */
const SESSION_STALE_KEY = 'session_stale'
const SESSION_EXPIRES_AT_KEY = 'expiresAt'

function resolveNow(env: ModularSelectionStorageEnv): number {
  return typeof env.now === 'function' ? env.now() : Date.now()
}

/** Removes the session copy and reports whether it is really gone. */
function dropSessionSelection(storage: ModularSelectionStorageLike | null | undefined): boolean {
  try {
    if (typeof storage?.removeItem === 'function') storage.removeItem(MODULAR_SELECTION_STORAGE_KEY)
    else storage?.setItem(MODULAR_SELECTION_STORAGE_KEY, '')
    return !storage?.getItem(MODULAR_SELECTION_STORAGE_KEY)
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
    return false
  }
}

function readRawSessionSelection(env: ModularSelectionStorageEnv): string | null {
  try {
    return env.sessionStorage?.getItem(MODULAR_SELECTION_STORAGE_KEY) || null
  } catch {
    return null
  }
}

function isSessionSelectionStale(env: ModularSelectionStorageEnv): boolean {
  const raw = readRawSessionSelection(env)
  if (!raw) return false
  try {
    return JSON.parse(readSelectionCookie(env.document) || '{}')?.[SESSION_STALE_KEY] === raw
  } catch {
    return false
  }
}

export function persistModularPricingSelection(selection: ModularPricingSelection, env?: ModularSelectionStorageEnv): void {
  const sanitized = sanitizeModularPricingSelection(selection)
  if (!sanitized) return
  const json = JSON.stringify(sanitized)
  const resolved = resolveBrowserStorageEnv(env)
  const sessionJson = JSON.stringify({ ...sanitized, [SESSION_EXPIRES_AT_KEY]: resolveNow(resolved) + MODULAR_SELECTION_TTL_MS })
  let cookieValue = json
  try {
    resolved.sessionStorage?.setItem(MODULAR_SELECTION_STORAGE_KEY, sessionJson)
  } catch {
    // Quota or restricted storage: an older selection must not outlive this one, so the cookie takes over.
    if (!dropSessionSelection(resolved.sessionStorage)) {
      const staleSession = readRawSessionSelection(resolved)
      if (staleSession) cookieValue = JSON.stringify({ ...sanitized, [SESSION_STALE_KEY]: staleSession })
    }
  }
  writeSelectionCookie(resolved, cookieValue, MODULAR_SELECTION_MAX_AGE_SECONDS)
}

export function isNonBuilderRegisterHref(href: string | null | undefined, origin = 'https://capgo.app'): boolean {
  const trimmed = href?.trim()
  if (!trimmed) return false
  try {
    const baseOrigin = origin && origin !== 'null' ? origin.trim() : 'https://capgo.app'
    const resolvedBase = new URL(baseOrigin || 'https://capgo.app')
    const parsed = new URL(trimmed, resolvedBase)
    if (parsed.origin !== resolvedBase.origin) return false
    if (!isTranslationRegisterPath(parsed.pathname)) return false
    return !parseModularPricingSelection(parsed.search)
  } catch {
    return false
  }
}

function readCookieModularPricingSelection(env: ModularSelectionStorageEnv): ModularPricingSelection | null {
  try {
    return deserializeModularPricingSelection(readSelectionCookie(env.document))
  } catch {
    return null
  }
}

function readSessionModularPricingSelection(env: ModularSelectionStorageEnv): ModularPricingSelection | null {
  try {
    const raw = env.sessionStorage?.getItem(MODULAR_SELECTION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const expiresAt = parsed?.[SESSION_EXPIRES_AT_KEY]
    if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= resolveNow(env)) {
      dropSessionSelection(env.sessionStorage)
      return null
    }
    return sanitizeModularPricingSelection(parsed)
  } catch {
    return null
  }
}

export function readStoredModularPricingSelection(env?: ModularSelectionStorageEnv): ModularPricingSelection | null {
  const resolved = resolveBrowserStorageEnv(env)
  if (isSessionSelectionStale(resolved)) return readCookieModularPricingSelection(resolved)
  const fromSession = readSessionModularPricingSelection(resolved)
  if (fromSession) return fromSession
  return readCookieModularPricingSelection(resolved)
}

function normalizeRegisterPathname(pathname: string | null | undefined): string | null {
  if (typeof pathname !== 'string') return null
  const trimmed = pathname.trim()
  if (!trimmed || !isTranslationRegisterPath(trimmed)) return null
  return trimmed.replace(/\/+$/, '').toLowerCase() || '/'
}

function dropLocaleSwitchHandoff(storage: ModularSelectionStorageLike | null | undefined): void {
  try {
    if (typeof storage?.removeItem === 'function') storage.removeItem(MODULAR_LOCALE_SWITCH_STORAGE_KEY)
    else storage?.setItem(MODULAR_LOCALE_SWITCH_STORAGE_KEY, '')
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

function dropActiveRegisterPath(storage: ModularSelectionStorageLike | null | undefined): void {
  try {
    if (typeof storage?.removeItem === 'function') storage.removeItem(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)
    else storage?.setItem(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY, '')
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

function readActiveRegisterPath(storage: ModularSelectionStorageLike | null | undefined): string | null {
  try {
    return normalizeRegisterPathname(storage?.getItem(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY))
  } catch {
    return null
  }
}

function writeActiveRegisterPath(pathname: string | null | undefined, storage: ModularSelectionStorageLike | null | undefined): void {
  const normalized = normalizeRegisterPathname(pathname)
  if (!normalized) {
    dropActiveRegisterPath(storage)
    return
  }
  try {
    storage?.setItem(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY, normalized)
  } catch {
    dropActiveRegisterPath(storage)
  }
}

function isModularNavigationType(value: unknown): value is ModularNavigationType {
  return value === 'navigate' || value === 'reload' || value === 'back_forward' || value === 'prerender'
}

export function getCurrentNavigationType(win?: { readonly performance?: ModularPerformanceLike | null } | null): ModularNavigationType | null {
  try {
    const perf = win !== undefined ? win?.performance : (globalThis as unknown as BrowserStorageGlobals).performance
    const entry = perf?.getEntriesByType?.('navigation')?.[0] as { type?: unknown } | undefined
    return isModularNavigationType(entry?.type) ? entry.type : null
  } catch {
    return null
  }
}

export function resolveModularLocaleSwitchTargetPath(href: string | null | undefined, origin = 'https://capgo.app'): string | null {
  const trimmed = href?.trim()
  if (!trimmed) return null
  try {
    const baseOrigin = origin && origin !== 'null' ? origin.trim() : 'https://capgo.app'
    const resolvedBase = new URL(baseOrigin || 'https://capgo.app')
    const parsed = new URL(trimmed, resolvedBase)
    if (parsed.origin !== resolvedBase.origin) return null
    return normalizeRegisterPathname(parsed.pathname)
  } catch {
    return null
  }
}

/**
 * Records a short-lived, one-shot same-tab handoff before a register locale switch.
 * Needed because `_headers` sets `Referrer-Policy: strict-origin`, which strips pathnames from `document.referrer`.
 */
export function markModularPricingLocaleSwitch(targetPathname: string | null | undefined, env?: ModularSelectionStorageEnv): boolean {
  const targetPath = normalizeRegisterPathname(targetPathname)
  if (!targetPath) return false
  const resolved = resolveBrowserStorageEnv(env)
  if (!resolved.sessionStorage) return false
  try {
    resolved.sessionStorage.setItem(MODULAR_LOCALE_SWITCH_STORAGE_KEY, JSON.stringify({ targetPath, createdAt: resolveNow(resolved) }))
    return true
  } catch {
    return false
  }
}

export function clearModularPricingLocaleSwitch(env?: ModularSelectionStorageEnv): void {
  const resolved = resolveBrowserStorageEnv(env)
  dropLocaleSwitchHandoff(resolved.sessionStorage)
}

export function consumeModularPricingLocaleSwitch(currentPathname: string | null | undefined, env?: ModularSelectionStorageEnv): boolean {
  const resolved = resolveBrowserStorageEnv(env)
  let raw: string | null = null
  try {
    raw = resolved.sessionStorage?.getItem(MODULAR_LOCALE_SWITCH_STORAGE_KEY) ?? null
  } catch {
    raw = null
  }
  if (raw !== null) dropLocaleSwitchHandoff(resolved.sessionStorage)
  if (!raw) return false
  const normalizedCurrent = normalizeRegisterPathname(currentPathname)
  if (!normalizedCurrent) return false
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const targetPath = normalizeRegisterPathname(typeof parsed?.targetPath === 'string' ? parsed.targetPath : null)
    const createdAt = parsed?.createdAt
    const now = resolveNow(resolved)
    return (
      targetPath === normalizedCurrent &&
      typeof createdAt === 'number' &&
      Number.isFinite(createdAt) &&
      now >= createdAt &&
      now - createdAt < MODULAR_LOCALE_SWITCH_TTL_MS
    )
  } catch {
    return false
  }
}

/**
 * Stored selection for a /register/ page opened without builder params. It is only restored when the visit continues
 * the builder flow: via the one-shot locale-switch handoff, on a same-path reload or back/forward return to the active
 * registration page, from another /register/ page (when referrer includes path), or back from the console sign-in or
 * OAuth screens. This tab's own copy wins over the cookie, which other tabs share. Any other arrival (homepage, blog,
 * plan CTA, direct) is a new visit.
 */
function readContinuedModularPricingSelection(
  env: ModularSelectionStorageEnv,
  fromLocaleSwitch: boolean,
  navigationType: ModularNavigationType | null,
): ModularPricingSelection | null {
  if (fromLocaleSwitch) return readStoredModularPricingSelection(env)
  const currentPath = normalizeRegisterPathname(env.location?.pathname)
  const isSamePathReloadOrHistory =
    (navigationType === 'reload' || navigationType === 'back_forward') &&
    currentPath !== null &&
    readActiveRegisterPath(env.sessionStorage) === currentPath
  if (isSamePathReloadOrHistory) return readStoredModularPricingSelection(env)
  try {
    const referrer = new URL(env.document?.referrer ?? '')
    const fromRegister = referrer.hostname === env.location?.hostname && isTranslationRegisterPath(referrer.pathname)
    if (fromRegister || referrer.origin === 'https://console.capgo.app') return readStoredModularPricingSelection(env)
  } catch {
    // No referrer: a direct visit.
  }
  return null
}

/** The Worker marks register pages too when PRICING_EXP_DISABLED is set. */
function isPricingExpDisabledOnPage(env: ModularSelectionStorageEnv): boolean {
  return env.document?.querySelector?.(`meta[name="${PRICING_EXP_STATUS_META_NAME}"]`)?.getAttribute?.('content') === 'disabled'
}

export function clearModularPricingSelection(env?: ModularSelectionStorageEnv): void {
  const resolved = resolveBrowserStorageEnv(env)
  dropSessionSelection(resolved.sessionStorage)
  dropLocaleSwitchHandoff(resolved.sessionStorage)
  dropActiveRegisterPath(resolved.sessionStorage)
  writeSelectionCookie(resolved, '', 0)
}

export function captureModularPricingSelectionFromSearch(
  search?: string | URLSearchParams | null,
  env?: ModularSelectionStorageEnv,
  navigationType?: ModularNavigationType | null,
): ModularPricingSelection | null {
  const resolved = resolveBrowserStorageEnv(env)
  const effectiveSearch = search !== undefined ? search : resolved.location?.search
  const fromLocaleSwitch = consumeModularPricingLocaleSwitch(resolved.location?.pathname, resolved)
  const effectiveNavigationType = navigationType ?? resolved.navigationType ?? getCurrentNavigationType(resolved)
  const selection = isPricingExpDisabledOnPage(resolved)
    ? null
    : (parseModularPricingSelection(effectiveSearch) ?? readContinuedModularPricingSelection(resolved, fromLocaleSwitch, effectiveNavigationType))
  if (selection) {
    persistModularPricingSelection(selection, resolved)
    writeActiveRegisterPath(resolved.location?.pathname, resolved.sessionStorage)
  } else {
    dropActiveRegisterPath(resolved.sessionStorage)
    if (readStoredModularPricingSelection(resolved)) clearModularPricingSelection(resolved)
  }
  return selection
}

export function toModularSelectionEventProps(selection: ModularPricingSelection | null | undefined): Record<string, string> {
  const sanitized = sanitizeModularPricingSelection(selection)
  if (!sanitized) return {}
  const props: Record<string, string> = { pricing_exp: sanitized.pricing_exp, pricing_scale: sanitized.scale }
  if (sanitized.addons.length > 0) props.pricing_addons = sanitized.addons.join(',')
  if (sanitized.interval) props.pricing_interval = sanitized.interval
  return props
}

export function buildConsoleRedirectTarget(basePath: string, selection: ModularPricingSelection | null | undefined): string {
  const normalizedPath = basePath.trim() || '/app'
  const sanitized = sanitizeModularPricingSelection(selection)
  if (!sanitized) return normalizedPath
  const url = new URL(normalizedPath, 'https://console.capgo.app')
  url.searchParams.set(PRICING_EXP_QUERY_PARAM, sanitized.pricing_exp)
  url.searchParams.set('scale', sanitized.scale)
  if (sanitized.addons.length > 0) url.searchParams.set('addons', sanitized.addons.join(','))
  if (sanitized.interval) url.searchParams.set('interval', sanitized.interval)
  return `${url.pathname}${url.search}${url.hash}`
}

export function decorateConsoleLoginUrl(href: string, selection: ModularPricingSelection | null | undefined, defaultTo = '/app'): string {
  const sanitized = sanitizeModularPricingSelection(selection)
  if (!sanitized) return href
  try {
    const url = new URL(href)
    if (url.hostname !== 'console.capgo.app') return href
    const existingTo = url.searchParams.get('to')
    const baseTo = existingTo && existingTo.startsWith('/') && !existingTo.startsWith('//') ? existingTo : defaultTo
    url.searchParams.set('to', buildConsoleRedirectTarget(baseTo, sanitized))
    return url.toString()
  } catch {
    return href
  }
}

export interface ModularAnalyticsPayload {
  readonly pricing_exp: 'modular_pricing'
  readonly scale_id: UsageScaleId
  readonly billing_period: BillingInterval
  readonly selected_addons: string
  readonly selected_addon_count: number
  readonly active_bundle: ModularBundleId | 'none'
  readonly estimated_monthly_usd: number
  readonly estimated_annual_usd: number
  readonly bundle_savings_monthly_usd: number
}

export function buildModularAnalyticsPayload(
  scaleId: UsageScaleId,
  selectedAddonIds: readonly string[],
  billing: BillingInterval,
): ModularAnalyticsPayload {
  const breakdown = calculateModularPricing(scaleId, selectedAddonIds, billing)
  return {
    pricing_exp: 'modular_pricing',
    scale_id: breakdown.scale.id,
    billing_period: billing,
    selected_addons: breakdown.selectedAddons.map((addon) => addon.id).join(','),
    selected_addon_count: breakdown.selectedAddons.length,
    active_bundle: breakdown.activeBundle?.id ?? 'none',
    estimated_monthly_usd: breakdown.displayTotalPerMonthUsd,
    estimated_annual_usd: breakdown.totalAnnualUsd,
    bundle_savings_monthly_usd: breakdown.bundleSavingsMonthlyUsd,
  }
}
