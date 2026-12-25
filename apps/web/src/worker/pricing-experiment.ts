import { splitLocalePath } from '../../../shared/localizedLegacyPathRedirect'
import { isTranslationRegisterPath } from '../../../shared/translationQueryParams'
import {
  isPricingExpVariant,
  parsePricingExpOverride,
  PRICING_EXP_FLAG_KEY,
  PRICING_EXP_META_NAME,
  PRICING_EXP_STATUS_META_NAME,
  type PricingExpVariant,
} from '../lib/modularPricing'
import { workerCache } from './cached-json'
import type { BackgroundContext } from './types'

export interface PricingExperimentEnv {
  PRICING_EXP_DISABLED?: string
  POSTHOG_LANDING_PROJECT?: string
}

const POSTHOG_FLAGS_URL = 'https://eu.i.posthog.com/flags/?v=2'
// Public browser project identifier (Project 72308, same token embedded in posthog.astro).
const DEFAULT_LANDING_PROJECT_ID = 'phc_VwWolDCQHVlAFmRbGjkjV8LTp0xw3SgzJq0D2ZN0lce'
const REMOTE_CACHE_ORIGIN = 'https://capgo.app/__internal/pricing-decoupled-exp'
const DECISION_CACHE_TTL_SECONDS = 60
const FAILURE_BACKOFF_SECONDS = 30
const REMOTE_FETCH_TIMEOUT_MS = 500
const VISITOR_COOKIE_NAME = 'capgo_pricing_vid'
const VISITOR_COOKIE_MAX_AGE = 90 * 24 * 60 * 60
const SAFE_VID = /^[\w-]{8,64}$/
const BOT_UA_TOKENS = [
  'bot',
  'crawler',
  'spider',
  'slurp',
  'googlebot',
  'bingbot',
  'yandex',
  'duckduckbot',
  'baiduspider',
  'facebookexternalhit',
  'twitterbot',
  'linkedinbot',
  'whatsapp',
  'slackbot',
  'discordbot',
  'gptbot',
  'claudebot',
  'anthropic-ai',
  'perplexitybot',
  'oai-searchbot',
  'applebot',
  'lighthouse',
  'pagespeed',
  'curl',
  'wget',
  'python-requests',
  'go-http-client',
  'headlesschrome',
]

type EvaluationResult =
  | { status: 'active'; variant: PricingExpVariant }
  | { status: 'disabled' }
  | { status: 'unavailable' }

let failureBackoffUntilMs = 0

export function resetPricingExpBackoffForTests(): void {
  failureBackoffUntilMs = 0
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

export function isPricingExperimentPath(pathname: string): boolean {
  const { path: normalizedPath } = splitLocalePath(pathname)
  return normalizedPath === '/pricing' || normalizedPath === '/pricing/'
}

function isLikelyBot(userAgent: string | null): boolean {
  if (!userAgent) return false
  const normalized = userAgent.toLowerCase()
  return BOT_UA_TOKENS.some((token) => normalized.includes(token))
}

function isPricingExpDisabled(env: PricingExperimentEnv): boolean {
  return env.PRICING_EXP_DISABLED === '1' || env.PRICING_EXP_DISABLED === 'true'
}

function isEligibleHtmlResponse(request: Request, response: Response): boolean {
  if (request.method !== 'GET') return false
  if (response.status !== 200) return false
  if (!response.headers.get('content-type')?.includes('text/html')) return false
  // Never alter HTML fetched by the translation Worker into the shared R2 translation cache.
  return !request.headers.has('X-Capgo-Translation-Origin')
}

function visitorCookieHeader(visitorId: string, url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  return `${VISITOR_COOKIE_NAME}=${encodeURIComponent(visitorId)}; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; SameSite=Lax; HttpOnly${secure}`
}

function resolveCache(cacheOption: Cache | null | undefined): Cache | undefined {
  if (cacheOption === null) return undefined
  if (cacheOption !== undefined) return cacheOption
  return typeof caches === 'undefined' ? undefined : workerCache()
}

function decisionCacheRequest(visitorId: string): Request {
  return new Request(`${REMOTE_CACHE_ORIGIN}?vid=${encodeURIComponent(visitorId)}`, { method: 'GET' })
}

async function readCachedDecision(cache: Cache | undefined, visitorId: string): Promise<EvaluationResult | null> {
  if (!cache) return null
  try {
    const cached = await cache.match(decisionCacheRequest(visitorId))
    if (!cached) return null
    const parsed = (await cached.json()) as { status?: unknown; variant?: unknown }
    if (parsed.status === 'disabled') return { status: 'disabled' }
    if (parsed.status === 'active' && isPricingExpVariant(parsed.variant)) {
      return { status: 'active', variant: parsed.variant }
    }
    return null
  } catch {
    return null
  }
}

async function writeCachedDecision(cache: Cache | undefined, visitorId: string, result: EvaluationResult): Promise<void> {
  if (!cache || result.status === 'unavailable') return
  try {
    await cache.put(
      decisionCacheRequest(visitorId),
      new Response(JSON.stringify(result), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${DECISION_CACHE_TTL_SECONDS}`,
        },
      }),
    )
  } catch {
    // Non-fatal: cache write errors never block page serving.
  }
}

async function fetchPostHogPricingVariant(fetchImpl: typeof fetch, projectId: string, visitorId: string): Promise<EvaluationResult> {
  try {
    const response = await fetchImpl(POSTHOG_FLAGS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: projectId,
        distinct_id: visitorId,
      }),
      signal: AbortSignal.timeout(REMOTE_FETCH_TIMEOUT_MS),
    })
    if (!response.ok) return { status: 'unavailable' }

    const json = (await response.json()) as {
      flags?: Record<string, { enabled?: boolean; variant?: unknown; failed?: boolean }>
      errorsWhileComputingFlags?: boolean
      quotaLimited?: unknown
    }
    if (!json || typeof json !== 'object' || !json.flags || typeof json.flags !== 'object') {
      return { status: 'unavailable' }
    }

    const flag = json.flags[PRICING_EXP_FLAG_KEY]
    const quotaLimited = Array.isArray(json.quotaLimited) && json.quotaLimited.includes('feature_flags')
    if (quotaLimited || flag?.failed === true || (!flag && json.errorsWhileComputingFlags === true)) {
      return { status: 'unavailable' }
    }

    if (!flag || flag.enabled === false) {
      return { status: 'disabled' }
    }

    // Fail closed without counting as an active control exposure if PostHog returns an unknown variant string.
    if (!isPricingExpVariant(flag.variant)) {
      return { status: 'unavailable' }
    }
    return { status: 'active', variant: flag.variant }
  } catch {
    return { status: 'unavailable' }
  }
}

async function evaluatePricingVariant(
  visitorId: string,
  projectId: string,
  fetchImpl: typeof fetch,
  cache: Cache | undefined,
  ctx?: BackgroundContext,
): Promise<EvaluationResult> {
  const cached = await readCachedDecision(cache, visitorId)
  if (cached) return cached

  if (Date.now() < failureBackoffUntilMs) {
    return { status: 'unavailable' }
  }

  const result = await fetchPostHogPricingVariant(fetchImpl, projectId, visitorId)
  if (result.status === 'unavailable') {
    failureBackoffUntilMs = Date.now() + FAILURE_BACKOFF_SECONDS * 1000
    return result
  }

  failureBackoffUntilMs = 0
  const writePromise = writeCachedDecision(cache, visitorId, result)
  if (ctx) {
    ctx.waitUntil(writePromise)
  } else {
    await writePromise
  }
  return result
}

const TREATMENT_SELECTOR = '[data-pricing-exp-only="modular_pricing"]'

/**
 * Applies a decided variant to the page. A cached translation made before the experiment has no treatment markup and
 * shows control whatever the decision is, so it is not marked as treatment and records no exposure.
 */
async function renderPricingVariant(response: Response, headers: Headers, variant: PricingExpVariant, status?: 'override'): Promise<Response> {
  const init = { status: response.status, statusText: response.statusText, headers }
  if (variant === 'control') return buildPricingRewriter(variant, status).transform(new Response(response.body, init))

  // The variant meta goes into <head>, before the markup it depends on, so the page has to be read first.
  const html = await response.text()
  let hasTreatment = false
  await new HTMLRewriter()
    .on(TREATMENT_SELECTOR, {
      element() {
        hasTreatment = true
      },
    })
    .transform(new Response(html))
    .text()
  return buildPricingRewriter(hasTreatment ? variant : null, status).transform(new Response(html, init))
}

function buildPricingRewriter(variant: PricingExpVariant | null, status?: 'override'): HTMLRewriter {
  const statusMeta = status ? `<meta name="${PRICING_EXP_STATUS_META_NAME}" content="${status}">` : ''
  const variantMeta = variant ? `<meta name="${PRICING_EXP_META_NAME}" content="${variant}">` : ''
  const metaTags = `${statusMeta}${variantMeta}`
  const rewriter = new HTMLRewriter()
    .on('head', {
      element(element) {
        if (metaTags) element.prepend(metaTags, { html: true })
      },
    })
    .on('[data-pricing-exp-root]', {
      element(element) {
        if (variant) element.setAttribute('data-pricing-exp', variant)
      },
    })

  if (variant === 'modular_pricing') {
    // Strip hidden on the edge so treatment renders on first paint with zero CLS.
    rewriter.on(TREATMENT_SELECTOR, {
      element(element) {
        element.removeAttribute('hidden')
      },
    })
  }

  return rewriter
}

function tagPricingDisabled(response: Response, setCookieHeader?: string): Response {
  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-Capgo-Pricing-Exp', 'disabled')
  if (setCookieHeader) {
    headers.append('Set-Cookie', setCookieHeader)
  }
  const metaTags = `<meta name="${PRICING_EXP_STATUS_META_NAME}" content="disabled"><meta name="${PRICING_EXP_META_NAME}" content="control">`
  return new HTMLRewriter()
    .on('head', {
      element(element) {
        element.prepend(metaTags, { html: true })
      },
    })
    .on('[data-pricing-exp-root]', {
      element(element) {
        element.setAttribute('data-pricing-exp', 'control')
      },
    })
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }))
}

function tagPricingUnavailable(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  headers.set('Cache-Control', 'private, no-store')
  const metaTag = `<meta name="${PRICING_EXP_STATUS_META_NAME}" content="unavailable">`
  return new HTMLRewriter()
    .on('head', {
      element(element) {
        element.prepend(metaTag, { html: true })
      },
    })
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }))
}

export async function withPricingExperiment(
  request: Request,
  response: Response,
  env: PricingExperimentEnv = {},
  ctx?: BackgroundContext,
  options?: { fetchImpl?: typeof fetch; cache?: Cache | null },
): Promise<Response> {
  if (!isEligibleHtmlResponse(request, response)) return response
  // Idempotent across upstream/downstream Workers (e.g. web Worker + translation Worker).
  if (response.headers.has('X-Capgo-Pricing-Exp')) return response

  const url = new URL(request.url)
  const isPricingPage = isPricingExperimentPath(url.pathname)
  if (!isPricingPage && !isTranslationRegisterPath(url.pathname)) return response

  // Explicit kill switch: always emit disabled marker + control variant, overriding ?pricing_exp=.
  // Register pages get it too, so register.ts stops tracking and forwarding a modular selection.
  if (isPricingExpDisabled(env)) return tagPricingDisabled(response)
  if (!isPricingPage) return response

  // Deterministic QA & screenshot override (?pricing_exp=modular_pricing|control) bypasses bot filter & remote fetch.
  const overrideVariant = parsePricingExpOverride(url.searchParams)
  if (overrideVariant) {
    const headers = new Headers(response.headers)
    headers.delete('Content-Length')
    headers.set('Cache-Control', 'private, no-store')
    headers.set('X-Capgo-Pricing-Exp', overrideVariant)
    return renderPricingVariant(response, headers, overrideVariant, 'override')
  }

  // Fail closed to untouched control for bots & crawlers (zero PostHog quota waste, zero cookie pollution).
  if (isLikelyBot(request.headers.get('user-agent'))) return response

  const cookieHeader = request.headers.get('cookie')
  const existingVidRaw = readCookie(cookieHeader, VISITOR_COOKIE_NAME)
  const existingVid = existingVidRaw && SAFE_VID.test(existingVidRaw) ? existingVidRaw : undefined
  const visitorId = existingVid ?? crypto.randomUUID()

  const cache = resolveCache(options?.cache)
  const projectId = env.POSTHOG_LANDING_PROJECT?.trim() || DEFAULT_LANDING_PROJECT_ID
  const evaluation = await evaluatePricingVariant(visitorId, projectId, options?.fetchImpl ?? fetch, cache, ctx)

  if (evaluation.status === 'disabled') {
    return tagPricingDisabled(response, existingVid ? undefined : visitorCookieHeader(visitorId, url))
  }
  if (evaluation.status === 'unavailable') return tagPricingUnavailable(response)

  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  // Per-visitor variant & cookie must never be stored in a shared CDN cache.
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-Capgo-Pricing-Exp', evaluation.variant)
  if (!existingVid) {
    headers.append('Set-Cookie', visitorCookieHeader(visitorId, url))
  }

  return renderPricingVariant(response, headers, evaluation.variant)
}
