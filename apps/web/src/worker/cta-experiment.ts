import { splitLocalePath } from '../../../shared/localizedLegacyPathRedirect'
import {
  CTA_EXP_REMOTE_CONFIG_KEY,
  CTA_EXP_ROUND_META,
  CTA_EXP_STATUS_META,
  CTA_EXP_VARIANT_META,
  DEFAULT_CTA_ROUND_CONFIG,
  findCtaVariant,
  parseCtaRoundConfig,
  pickCtaVariant,
  type CtaRoundConfig,
  type CtaVariant,
} from '../lib/ctaExperimentConfig'
import { workerCache } from './cached-json'
import type { BackgroundContext } from './types'

export interface CtaExperimentEnv {
  CTA_EXP_DISABLED?: string
  POSTHOG_LANDING_PROJECT?: string
}

const POSTHOG_FLAGS_URL = 'https://eu.i.posthog.com/flags/?v=2'
// Public browser project identifier (same client token embedded in posthog.astro).
const DEFAULT_LANDING_PROJECT_ID = 'phc_VwWolDCQHVlAFmRbGjkjV8LTp0xw3SgzJq0D2ZN0lce'
const REMOTE_CONFIG_CACHE_URL = 'https://capgo.app/__internal/cta-experiment-config'
const REMOTE_CONFIG_STALE_URL = 'https://capgo.app/__internal/cta-experiment-config?stale'
const CONFIG_UNAVAILABLE_HEADER = 'X-Capgo-Cta-Unavailable'
const CONFIG_FRESH_TTL_SECONDS = 60
const CONFIG_FAILURE_FALLBACK_TTL_SECONDS = 30
const CONFIG_STALE_TTL_SECONDS = 300
const REMOTE_FETCH_TIMEOUT_MS = 500
const VISITOR_COOKIE_NAME = 'capgo_cta_vid'
const VISITOR_COOKIE_MAX_AGE = 90 * 24 * 60 * 60
const EXCLUSION_COOKIE_NAME = 'capgo_cta_excl'
const EXCLUSION_COOKIE_MAX_AGE = 30 * 24 * 60 * 60
const SAFE_VID = /^[\w-]{8,64}$/
const PAID_OFFERS = new Set(['direct', 'trial_card'])

// Fail closed when PostHog is unreachable on a cold cache so an outage never undoes a kill switch or mixes rounds.
const DISABLED_CTA_CONFIG: CtaRoundConfig = {
  ...DEFAULT_CTA_ROUND_CONFIG,
  enabled: false,
}

let coldFailureBackoffUntilMs = 0

export function resetCtaConfigBackoffForTests(): void {
  coldFailureBackoffUntilMs = 0
}

function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined
  const prefix = `${name}=`
  for (const rawPart of cookieHeader.split(';')) {
    const part = rawPart.trim()
    if (!part.startsWith(prefix)) continue
    try {
      return decodeURIComponent(part.slice(prefix.length))
    } catch {
      return undefined
    }
  }
  return undefined
}

function hasQueryPaidOffer(url: URL, normalizedPath: string): boolean {
  const pathLower = normalizedPath.toLowerCase()
  if (pathLower === '/why' || pathLower.startsWith('/why/')) return true
  const queryOffer = url.searchParams.get('offer')
  return Boolean(queryOffer && PAID_OFFERS.has(queryOffer))
}

function hasCookiePaidOffer(cookieHeader: string | null): boolean {
  if (readCookie(cookieHeader, EXCLUSION_COOKIE_NAME) === '1') return true
  const attributionRaw = readCookie(cookieHeader, 'capgo_attribution')
  if (!attributionRaw) return false
  try {
    const parsed = JSON.parse(attributionRaw) as { offer?: unknown }
    return typeof parsed.offer === 'string' && PAID_OFFERS.has(parsed.offer)
  } catch {
    return false
  }
}

function isHtmlDocumentResponse(request: Request, response: Response, env: CtaExperimentEnv): boolean {
  if (env.CTA_EXP_DISABLED === '1' || env.CTA_EXP_DISABLED === 'true') return false
  if (request.method !== 'GET') return false
  // Only inspect complete 200 HTML responses; never tag 304 Not Modified or error/redirect responses.
  if (response.status !== 200) return false
  if (!response.headers.get('content-type')?.includes('text/html')) return false
  // Never alter HTML fetched by the translation Worker into the shared R2 translation cache.
  return !request.headers.has('X-Capgo-Translation-Origin')
}

function visitorCookieHeader(visitorId: string, url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  // Dedicated CTA bucketing cookie so it never collides with client-side capgo_exp_vid used by other experiments.
  return `${VISITOR_COOKIE_NAME}=${encodeURIComponent(visitorId)}; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; SameSite=Lax; HttpOnly${secure}`
}

function exclusionCookieHeader(url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  return `${EXCLUSION_COOKIE_NAME}=1; Path=/; Max-Age=${EXCLUSION_COOKIE_MAX_AGE}; SameSite=Lax${secure}`
}

function persistPaidExclusion(response: Response, url: URL): Response {
  const headers = new Headers(response.headers)
  headers.append('Set-Cookie', exclusionCookieHeader(url))
  headers.set('Cache-Control', 'private, no-store')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

async function fetchRemoteCtaConfig(fetchImpl: typeof fetch, projectId: string): Promise<CtaRoundConfig | null> {
  const response = await fetchImpl(POSTHOG_FLAGS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: projectId,
      distinct_id: 'capgo-cta-exp-config',
    }),
    signal: AbortSignal.timeout(REMOTE_FETCH_TIMEOUT_MS),
  })
  if (!response.ok) return null
  const json = (await response.json()) as {
    flags?: Record<string, { enabled?: boolean; failed?: boolean; metadata?: { payload?: unknown } }>
    errorsWhileComputingFlags?: boolean
    quotaLimited?: unknown
  }
  if (!json || typeof json !== 'object' || !json.flags || typeof json.flags !== 'object') return null
  const flag = json.flags[CTA_EXP_REMOTE_CONFIG_KEY]
  const quotaLimited = Array.isArray(json.quotaLimited) && json.quotaLimited.includes('feature_flags')
  // Treat PostHog quota limits or failed flag evaluation as transient unavailability, not an intentional disable.
  if (quotaLimited || flag?.failed === true || (!flag && json.errorsWhileComputingFlags === true)) {
    return null
  }
  // A missing or disabled flag in a valid PostHog response explicitly turns the experiment off.
  if (!flag || flag.enabled === false) {
    return DISABLED_CTA_CONFIG
  }
  return parseCtaRoundConfig(flag.metadata?.payload)
}

interface LoadedCtaConfig {
  config: CtaRoundConfig
  unavailable: boolean
}

async function readCachedConfig(cache: Cache | undefined, key: Request): Promise<LoadedCtaConfig | null> {
  if (!cache) return null
  try {
    const cached = await cache.match(key)
    if (!cached) return null
    const parsed = parseCtaRoundConfig(await cached.text())
    if (!parsed) return null
    return { config: parsed, unavailable: cached.headers.get(CONFIG_UNAVAILABLE_HEADER) === '1' }
  } catch {
    return null
  }
}

async function writeCachedConfig(cache: Cache | undefined, freshKey: Request, staleKey: Request, config: CtaRoundConfig): Promise<void> {
  if (!cache) return
  const serialized = JSON.stringify(config)
  await Promise.allSettled([
    cache.put(
      freshKey,
      new Response(serialized, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CONFIG_FRESH_TTL_SECONDS}` },
      }),
    ),
    cache.put(
      staleKey,
      new Response(serialized, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CONFIG_STALE_TTL_SECONDS}` },
      }),
    ),
  ])
}

async function writeFailureFallback(cache: Cache | undefined, freshKey: Request, fallbackConfig: CtaRoundConfig, unavailable: boolean): Promise<void> {
  coldFailureBackoffUntilMs = Date.now() + CONFIG_FAILURE_FALLBACK_TTL_SECONDS * 1000
  if (!cache) return
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': `public, max-age=${CONFIG_FAILURE_FALLBACK_TTL_SECONDS}`,
    }
    if (unavailable) {
      headers[CONFIG_UNAVAILABLE_HEADER] = '1'
    }
    await cache.put(freshKey, new Response(JSON.stringify(fallbackConfig), { headers }))
  } catch {
    // Backoff timestamp still protects this isolate when Cache API is unavailable.
  }
}

async function resolveRemoteRefresh(
  fetchImpl: typeof fetch,
  projectId: string,
  cache: Cache | undefined,
  freshKey: Request,
  staleKey: Request,
  staleConfig: CtaRoundConfig | null,
): Promise<LoadedCtaConfig> {
  try {
    const remote = await fetchRemoteCtaConfig(fetchImpl, projectId)
    if (remote) {
      coldFailureBackoffUntilMs = 0
      await writeCachedConfig(cache, freshKey, staleKey, remote)
      return { config: remote, unavailable: false }
    }
    const unavailable = !staleConfig
    const fallback = staleConfig ?? DISABLED_CTA_CONFIG
    // Never extend staleKey TTL on a transient failure; only back off freshKey for 30s.
    await writeFailureFallback(cache, freshKey, fallback, unavailable)
    return { config: fallback, unavailable }
  } catch {
    const unavailable = !staleConfig
    const fallback = staleConfig ?? DISABLED_CTA_CONFIG
    await writeFailureFallback(cache, freshKey, fallback, unavailable)
    return { config: fallback, unavailable }
  }
}

async function loadActiveCtaConfig(ctx: BackgroundContext | undefined, fetchImpl: typeof fetch, cache: Cache | undefined, projectId: string): Promise<LoadedCtaConfig> {
  const freshKey = new Request(REMOTE_CONFIG_CACHE_URL, { method: 'GET' })
  const staleKey = new Request(REMOTE_CONFIG_STALE_URL, { method: 'GET' })

  const fresh = await readCachedConfig(cache, freshKey)
  if (fresh) return fresh

  const stale = await readCachedConfig(cache, staleKey)
  const staleConfig = stale?.config ?? null
  if (Date.now() < coldFailureBackoffUntilMs) {
    return staleConfig ? { config: staleConfig, unavailable: false } : { config: DISABLED_CTA_CONFIG, unavailable: true }
  }

  // Never share an outbound fetch promise across Worker requests: if the initiating request is cancelled,
  // workerd drops its I/O context and any request awaiting a shared promise would hang indefinitely.
  const refresh = () => resolveRemoteRefresh(fetchImpl, projectId, cache, freshKey, staleKey, staleConfig)

  if (staleConfig && ctx) {
    ctx.waitUntil(refresh())
    return { config: staleConfig, unavailable: false }
  }

  return refresh()
}

function resolveCache(cacheOption: Cache | null | undefined): Cache | undefined {
  if (cacheOption === null) return undefined
  if (cacheOption !== undefined) return cacheOption
  return typeof caches === 'undefined' ? undefined : workerCache()
}

function buildCtaRewriter(roundId: string, variant: CtaVariant): HTMLRewriter {
  const metaTags = `<meta name="${CTA_EXP_ROUND_META}" content="${roundId}"><meta name="${CTA_EXP_VARIANT_META}" content="${variant.id}">`
  const rewriter = new HTMLRewriter().on('head', {
    element(element) {
      element.prepend(metaTags, { html: true })
    },
  })

  if (variant.id === 'control') return rewriter

  const slotMap: Record<string, string | undefined> = {
    'signup-primary': variant.primaryLabel,
    'nav-primary': variant.navLabel,
    'pricing-primary': variant.pricingLabel,
    'register-submit': variant.registerLabel,
    'signup-note': variant.note,
  }
  for (const [slot, text] of Object.entries(slotMap)) {
    if (!text) continue
    rewriter.on(`[data-cta-exp-slot="${slot}"]`, {
      element(element) {
        element.setInnerContent(text)
      },
    })
  }
  if (variant.style && variant.style !== 'default') {
    const style = variant.style
    rewriter.on('[data-cta-exp-button="signup"], [data-cta-exp-button="nav"]', {
      element(element) {
        element.setAttribute('data-cta-exp-style', style)
      },
    })
  }
  return rewriter
}

function tagConfigUnavailable(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  // Never cache a transient fail-closed marker in a shared CDN cache.
  headers.set('Cache-Control', 'private, no-store')
  const metaTag = `<meta name="${CTA_EXP_STATUS_META}" content="unavailable">`
  return new HTMLRewriter()
    .on('head', {
      element(element) {
        element.prepend(metaTag, { html: true })
      },
    })
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }))
}

export async function withCtaExperiment(
  request: Request,
  response: Response,
  env: CtaExperimentEnv = {},
  ctx?: BackgroundContext,
  options?: { fetchImpl?: typeof fetch; cache?: Cache | null; configOverride?: CtaRoundConfig },
): Promise<Response> {
  if (!isHtmlDocumentResponse(request, response, env)) return response

  const url = new URL(request.url)
  const { localePrefix, path: normalizedPath } = splitLocalePath(url.pathname)
  const cookieHeader = request.headers.get('cookie')
  const queryPaid = hasQueryPaidOffer(url, normalizedPath)
  const cookiePaid = hasCookiePaidOffer(cookieHeader)
  if (queryPaid) {
    // Persist exclusion across subsequent navigations (including localized landings such as /fr/?offer=trial_card).
    return cookiePaid ? response : persistPaidExclusion(response, url)
  }
  // Keep localized pages in their translated language; run CTA copy variants on English routes only.
  if (localePrefix !== '' || cookiePaid) return response

  const cache = resolveCache(options?.cache)
  const projectId = env.POSTHOG_LANDING_PROJECT?.trim() || DEFAULT_LANDING_PROJECT_ID
  const loaded = options?.configOverride ? { config: options.configOverride, unavailable: false } : await loadActiveCtaConfig(ctx, options?.fetchImpl ?? fetch, cache, projectId)
  const config = loaded.config
  if (!config.enabled) {
    return loaded.unavailable ? tagConfigUnavailable(response) : response
  }

  const overrideVariant = findCtaVariant(config, url.searchParams.get('cta_override'))
  const existingVidRaw = readCookie(cookieHeader, VISITOR_COOKIE_NAME)
  const existingVid = existingVidRaw && SAFE_VID.test(existingVidRaw) ? existingVidRaw : undefined
  const visitorId = existingVid ?? crypto.randomUUID()
  const variant = overrideVariant ?? pickCtaVariant(visitorId, config)

  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  // Per-visitor variant & cookie must never be stored in a shared CDN cache.
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-Capgo-Cta-Round', config.roundId)
  headers.set('X-Capgo-Cta-Variant', variant.id)
  if (!existingVid && !overrideVariant) {
    headers.append('Set-Cookie', visitorCookieHeader(visitorId, url))
  }

  return buildCtaRewriter(config.roundId, variant).transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }))
}
