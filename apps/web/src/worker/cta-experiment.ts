import { splitLocalePath } from '../../../shared/localizedLegacyPathRedirect'
import { EXP_VISITOR_STORAGE_KEY } from '../lib/conversionExperiments'
import {
  CTA_EXP_REMOTE_CONFIG_KEY,
  CTA_EXP_ROUND_META,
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
const CONFIG_FRESH_TTL_SECONDS = 60
const CONFIG_FAILURE_FALLBACK_TTL_SECONDS = 30
const CONFIG_STALE_TTL_SECONDS = 7 * 24 * 60 * 60
const REMOTE_FETCH_TIMEOUT_MS = 500
const VISITOR_COOKIE_MAX_AGE = 90 * 24 * 60 * 60
const SAFE_VID = /^[\w-]{8,64}$/
const PAID_OFFERS = new Set(['direct', 'trial_card'])

let inFlightConfigRefresh: Promise<CtaRoundConfig> | null = null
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

function hasPaidAdOffer(url: URL, cookieHeader: string | null): boolean {
  const pathLower = url.pathname.toLowerCase()
  if (pathLower === '/why' || pathLower.startsWith('/why/')) return true

  const queryOffer = url.searchParams.get('offer')
  if (queryOffer && PAID_OFFERS.has(queryOffer)) return true

  const attributionRaw = readCookie(cookieHeader, 'capgo_attribution')
  if (!attributionRaw) return false
  try {
    const parsed = JSON.parse(attributionRaw) as { offer?: unknown }
    return typeof parsed.offer === 'string' && PAID_OFFERS.has(parsed.offer)
  } catch {
    return false
  }
}

function isEligibleForCtaExperiment(request: Request, response: Response, url: URL, env: CtaExperimentEnv): boolean {
  if (env.CTA_EXP_DISABLED === '1' || env.CTA_EXP_DISABLED === 'true') return false
  if (request.method !== 'GET') return false
  if (!response.headers.get('content-type')?.includes('text/html')) return false
  // Never alter HTML fetched by the translation Worker into the shared R2 translation cache.
  if (request.headers.has('X-Capgo-Translation-Origin')) return false
  // Keep localized pages in their translated language; run CTA copy variants on English routes only.
  if (splitLocalePath(url.pathname).localePrefix !== '') return false
  // Paid-ad visitors keep their exact legal/card-required offer copy untouched.
  return !hasPaidAdOffer(url, request.headers.get('cookie'))
}

function visitorCookieHeader(visitorId: string, url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  // Intentionally non-HttpOnly so client-side conversionExperiments.ts shares the exact same visitor id.
  return `${EXP_VISITOR_STORAGE_KEY}=${encodeURIComponent(visitorId)}; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; SameSite=Lax${secure}`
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
    flags?: Record<string, { enabled?: boolean; metadata?: { payload?: unknown } }>
  }
  const flag = json?.flags?.[CTA_EXP_REMOTE_CONFIG_KEY]
  if (!flag) return null
  if (flag.enabled === false) {
    return { ...DEFAULT_CTA_ROUND_CONFIG, enabled: false }
  }
  return parseCtaRoundConfig(flag.metadata?.payload)
}

async function readCachedConfig(cache: Cache | undefined, key: Request): Promise<CtaRoundConfig | null> {
  if (!cache) return null
  try {
    const cached = await cache.match(key)
    return cached ? parseCtaRoundConfig(await cached.text()) : null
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

async function writeFailureFallback(cache: Cache | undefined, freshKey: Request): Promise<void> {
  coldFailureBackoffUntilMs = Date.now() + CONFIG_FAILURE_FALLBACK_TTL_SECONDS * 1000
  if (!cache) return
  try {
    await cache.put(
      freshKey,
      new Response(JSON.stringify(DEFAULT_CTA_ROUND_CONFIG), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CONFIG_FAILURE_FALLBACK_TTL_SECONDS}` },
      }),
    )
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
): Promise<CtaRoundConfig> {
  try {
    const remote = await fetchRemoteCtaConfig(fetchImpl, projectId)
    if (remote) {
      coldFailureBackoffUntilMs = 0
      await writeCachedConfig(cache, freshKey, staleKey, remote)
      return remote
    }
    if (staleConfig) {
      await writeCachedConfig(cache, freshKey, staleKey, staleConfig)
      return staleConfig
    }
    await writeFailureFallback(cache, freshKey)
    return DEFAULT_CTA_ROUND_CONFIG
  } catch {
    if (staleConfig) return staleConfig
    await writeFailureFallback(cache, freshKey)
    return DEFAULT_CTA_ROUND_CONFIG
  }
}

async function loadActiveCtaConfig(ctx: BackgroundContext | undefined, fetchImpl: typeof fetch, cache: Cache | undefined, projectId: string): Promise<CtaRoundConfig> {
  const freshKey = new Request(REMOTE_CONFIG_CACHE_URL, { method: 'GET' })
  const staleKey = new Request(REMOTE_CONFIG_STALE_URL, { method: 'GET' })

  const fresh = await readCachedConfig(cache, freshKey)
  if (fresh) return fresh

  const staleConfig = await readCachedConfig(cache, staleKey)
  if (!staleConfig && Date.now() < coldFailureBackoffUntilMs) {
    return DEFAULT_CTA_ROUND_CONFIG
  }

  const refresh = () => {
    if (inFlightConfigRefresh) return inFlightConfigRefresh
    const promise = resolveRemoteRefresh(fetchImpl, projectId, cache, freshKey, staleKey, staleConfig).finally(() => {
      inFlightConfigRefresh = null
    })
    inFlightConfigRefresh = promise
    return promise
  }

  if (staleConfig && ctx) {
    ctx.waitUntil(refresh())
    return staleConfig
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

export async function withCtaExperiment(
  request: Request,
  response: Response,
  env: CtaExperimentEnv = {},
  ctx?: BackgroundContext,
  options?: { fetchImpl?: typeof fetch; cache?: Cache | null; configOverride?: CtaRoundConfig },
): Promise<Response> {
  const url = new URL(request.url)
  if (!isEligibleForCtaExperiment(request, response, url, env)) return response

  const cache = resolveCache(options?.cache)
  const projectId = env.POSTHOG_LANDING_PROJECT?.trim() || DEFAULT_LANDING_PROJECT_ID
  const config = options?.configOverride ?? (await loadActiveCtaConfig(ctx, options?.fetchImpl ?? fetch, cache, projectId))
  if (!config.enabled) return response

  const overrideVariant = findCtaVariant(config, url.searchParams.get('cta_override'))
  const existingVidRaw = readCookie(request.headers.get('cookie'), EXP_VISITOR_STORAGE_KEY)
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
