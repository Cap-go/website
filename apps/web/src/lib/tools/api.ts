import { readBoundedBytes, readBoundedText } from '../../../../shared/readBoundedText'
import { defaultLocale, locales } from '../../services/locale'
import { ToolInputError, createAndroidKeystoreBundle, createIosCertificateBundle, normalizeAndroidKeystoreInput, normalizeIosCertificateInput } from './signing'
import { createUdidMobileconfig, decodePayload, encodePayload, extractPlistXmlFromDeviceBody, parseUdidDevicePayload, signMobileconfig } from './udid'

export interface ToolApiEnv {
  IOS_UDID_PROFILE_SIGNING_CERT_PEM?: string
  IOS_UDID_PROFILE_SIGNING_KEY_PEM?: string
  IOS_UDID_PROFILE_SIGNING_CHAIN_PEM?: string
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
}

const UDID_RESULT_COOKIE = 'ios_udid_payload'
const UDID_RESULT_PATH = '/tools/ios-udid-finder/result/'
const UDID_RESULT_API_PATH = '/api/tools/ios-udid-finder/result'
const UDID_CALLBACK_PATH = '/api/tools/ios-udid-finder/callback'
const HEAVY_TOOL_RATE_LIMIT = 10
const HEAVY_TOOL_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const HEAVY_TOOL_RATE_LIMIT_MAX_ENTRIES = 2048
const MAX_SIGNING_BODY_BYTES = 64 * 1024
const MAX_UDID_CALLBACK_BYTES = 256 * 1024

class PayloadTooLargeError extends Error {
  constructor(message = 'Request payload is too large.') {
    super(message)
    this.name = 'PayloadTooLargeError'
  }
}

type RequestGuard = (request: Request) => Response | null

type RateLimiterOptions = {
  limit: number
  windowMs: number
  maxEntries?: number
  errorMessage?: string
}

type RateLimitEntry = {
  count: number
  lastAccess: number
  resetAt: number
}

/**
 * Merge header sets without losing repeated values. Spreading a Headers instance yields {}, which silently dropped
 * Set-Cookie and Cache-Control from callers that pass a Headers object.
 */
function mergeHeaders(...sources: HeadersInit[]): Headers {
  const merged = new Headers()
  for (const source of sources) {
    const headers = new Headers(source)
    headers.forEach((value, key) => {
      if (key !== 'set-cookie') merged.set(key, value)
    })
    for (const cookie of headers.getSetCookie()) merged.append('Set-Cookie', cookie)
  }
  return merged
}

function webJson(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: mergeHeaders(JSON_HEADERS, headers),
  })
}

function redirect(path: string, status = 302, headers: HeadersInit = {}): Response {
  return new Response(null, {
    status,
    headers: mergeHeaders(NO_STORE_HEADERS, headers, { Location: path }),
  })
}

function getCookie(request: Request, name: string): string | null {
  const cookies = request.headers.get('Cookie')
  if (!cookies) return null

  const prefix = `${name}=`
  for (const cookie of cookies.split(';')) {
    const trimmed = cookie.trim()
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length)
    }
  }

  return null
}

function getClientIdentifier(request: Request): string {
  const forwardedFor =
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for') ??
    request.headers.get('x-real-ip') ??
    request.headers.get('true-client-ip') ??
    request.headers.get('fly-client-ip')

  if (forwardedFor) {
    const [firstHop] = forwardedFor.split(',')
    const normalized = firstHop?.trim()
    if (normalized) {
      return normalized
    }
  }

  const userAgent = request.headers.get('user-agent')?.trim()
  return userAgent ? `ua:${userAgent}` : 'anonymous'
}

function pruneExpiredRateLimitEntries(entries: Map<string, RateLimitEntry>, now: number): void {
  for (const [key, entry] of entries) {
    if (entry.resetAt <= now) {
      entries.delete(key)
    }
  }
}

function evictLeastRecentlyUsedEntry(entries: Map<string, RateLimitEntry>): void {
  let oldestKey: string | null = null
  let oldestAccess = Number.POSITIVE_INFINITY

  for (const [key, entry] of entries) {
    if (entry.lastAccess < oldestAccess) {
      oldestKey = key
      oldestAccess = entry.lastAccess
    }
  }

  if (oldestKey) {
    entries.delete(oldestKey)
  }
}

function createRateLimiter({
  limit,
  windowMs,
  maxEntries = HEAVY_TOOL_RATE_LIMIT_MAX_ENTRIES,
  errorMessage = 'Too many requests. Please wait a few minutes and try again.',
}: RateLimiterOptions): RequestGuard {
  const entries = new Map<string, RateLimitEntry>()
  let nextPruneAt = 0

  return (request) => {
    const now = Date.now()
    if (now >= nextPruneAt) {
      pruneExpiredRateLimitEntries(entries, now)
      nextPruneAt = now + windowMs
    }

    const clientId = getClientIdentifier(request)
    const existing = entries.get(clientId)

    if (!existing || existing.resetAt <= now) {
      if (!existing && entries.size >= maxEntries) {
        evictLeastRecentlyUsedEntry(entries)
      }

      entries.set(clientId, {
        count: 1,
        lastAccess: now,
        resetAt: now + windowMs,
      })
      return null
    }

    existing.lastAccess = now
    if (existing.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
      return webJson({ error: errorMessage }, 429, {
        'Retry-After': String(retryAfter),
      })
    }

    existing.count += 1
    return null
  }
}

function appendCookie(headers: Headers, name: string, value: string, path: string, maxAge: number, secure: boolean, httpOnly = false): void {
  headers.append('Set-Cookie', `${name}=${value}; Max-Age=${maxAge}; Path=${path}; SameSite=Lax${secure ? '; Secure' : ''}${httpOnly ? '; HttpOnly' : ''}`)
}

function hasMatchingChallenge(expectedChallenge: string, payloadChallenge: string | undefined): boolean {
  return Boolean(expectedChallenge) && Boolean(payloadChallenge) && expectedChallenge === payloadChallenge
}

function normalizeLocale(locale: string | null): string | null {
  if (!locale) return null
  const normalized = locale.trim().toLowerCase()
  return locales.includes(normalized as (typeof locales)[number]) ? normalized : null
}

function getRouteLocale(searchParams: URLSearchParams): string | null {
  return normalizeLocale(searchParams.get('routeLocale') ?? searchParams.get('locale'))
}

function getUdidResultPath(routeLocale: string | null): string {
  return routeLocale && routeLocale !== defaultLocale ? `/${routeLocale}${UDID_RESULT_PATH}` : UDID_RESULT_PATH
}

async function parseJsonBody(request: Request): Promise<Record<string, unknown>> {
  const result = await readBoundedText(request, MAX_SIGNING_BODY_BYTES)
  if (result.status === 'too_large') {
    throw new PayloadTooLargeError()
  }
  if (result.status !== 'ok') {
    throw new SyntaxError('Invalid body')
  }
  const body = JSON.parse(result.text)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SyntaxError('Invalid body')
  }
  return body as Record<string, unknown>
}

async function handleSigningRequest<TInput, TResponse>(
  request: Request,
  normalize: (input: Record<string, unknown>) => TInput,
  create: (input: TInput) => Promise<TResponse>,
  validationMessage: string,
  internalErrorMessage: string,
  logLabel: string,
): Promise<Response> {
  try {
    const body = await parseJsonBody(request)
    const input = normalize(body)
    const payload = await create(input)
    return webJson(payload)
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return webJson({ error: error.message }, 413)
    }

    if (error instanceof SyntaxError) {
      return webJson({ error: validationMessage }, 400)
    }

    if (error instanceof ToolInputError) {
      return webJson({ error: error.message }, 400)
    }

    console.error(logLabel, error)
    return webJson({ error: internalErrorMessage }, 500)
  }
}

async function handleUdidProfile(request: Request, env: ToolApiEnv): Promise<Response> {
  try {
    const baseUrl = new URL(request.url)
    const challenge = crypto.randomUUID()
    const routeLocale = getRouteLocale(baseUrl.searchParams)
    const callbackUrl = new URL(UDID_CALLBACK_PATH, baseUrl)
    callbackUrl.searchParams.set('challenge', challenge)
    if (routeLocale) {
      callbackUrl.searchParams.set('routeLocale', routeLocale)
    }

    const profile = createUdidMobileconfig({
      callbackUrl: callbackUrl.toString(),
      organization: 'Capgo',
      displayName: 'Capgo Device Identifier',
      description: 'Install this profile to retrieve your iPhone or iPad UDID and device details.',
      challenge,
    })

    const signedProfile = await signMobileconfig(profile, {
      certificatePem: env.IOS_UDID_PROFILE_SIGNING_CERT_PEM,
      privateKeyPem: env.IOS_UDID_PROFILE_SIGNING_KEY_PEM,
      chainPem: env.IOS_UDID_PROFILE_SIGNING_CHAIN_PEM,
    })

    const headers = new Headers({
      'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="capgo-udid.mobileconfig"',
      'Content-Type': 'application/x-apple-aspen-config',
    })
    return new Response(signedProfile ?? profile, {
      status: 200,
      headers,
    })
  } catch (error) {
    console.error('Unexpected UDID profile generation failure', error)
    return webJson({ error: 'Internal server error generating the UDID profile.' }, 500)
  }
}

async function handleUdidCallback(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url)
  const routeLocale = getRouteLocale(requestUrl.searchParams)

  if (request.method === 'GET') {
    return redirect(routeLocale && routeLocale !== defaultLocale ? `/${routeLocale}/tools/ios-udid-finder/` : '/tools/ios-udid-finder/')
  }

  const readResult = await readBoundedBytes(request, MAX_UDID_CALLBACK_BYTES)
  if (readResult.status === 'too_large') {
    return webJson({ error: 'The device response payload is too large.' }, 413)
  }
  if (readResult.status !== 'ok') {
    return webJson({ error: 'Unable to read the device response payload.' }, 400)
  }
  const rawBytes = readResult.bytes
  const plistXml = extractPlistXmlFromDeviceBody(rawBytes)
  if (!plistXml) {
    console.warn('udid_callback_reject', {
      reason: 'no_plist',
      bodyLength: rawBytes.byteLength,
      contentType: request.headers.get('content-type') ?? '',
    })
    return webJson({ error: 'The device response did not include a plist payload.' }, 400)
  }

  const payload = parseUdidDevicePayload(plistXml)
  const expectedChallenge = requestUrl.searchParams.get('challenge') ?? ''

  if (!hasMatchingChallenge(expectedChallenge, payload.challenge)) {
    console.warn('udid_callback_reject', {
      reason: 'challenge_mismatch',
      hasUrlChallenge: Boolean(expectedChallenge),
      hasPayloadChallenge: Boolean(payload.challenge),
    })
    return webJson({ error: 'The device response challenge did not match the active UDID session.' }, 400)
  }

  if (!payload.udid.trim()) {
    console.warn('udid_callback_reject', {
      reason: 'missing_udid',
    })
    return webJson({ error: 'The device response did not include a UDID.' }, 400)
  }

  const encodedPayload = encodePayload(payload)
  const secure = requestUrl.protocol === 'https:'
  const headers = new Headers({
    ...NO_STORE_HEADERS,
    Location: `${getUdidResultPath(routeLocale)}?p=${encodedPayload}`,
  })
  appendCookie(headers, UDID_RESULT_COOKIE, encodedPayload, UDID_RESULT_API_PATH, 300, secure, true)

  return new Response(null, {
    status: 301,
    headers,
  })
}

async function handleUdidResult(request: Request): Promise<Response> {
  const secure = new URL(request.url).protocol === 'https:'
  const headers = new Headers(NO_STORE_HEADERS)
  appendCookie(headers, UDID_RESULT_COOKIE, '', UDID_RESULT_API_PATH, 0, secure, true)
  return webJson({ payload: decodePayload(getCookie(request, UDID_RESULT_COOKIE)) }, 200, headers)
}

function methodNotAllowed(methods: readonly string[]): Response {
  return webJson({ error: 'Method not allowed.' }, 405, { Allow: methods.join(', ') })
}

type RouteHandler = (request: Request, env: ToolApiEnv) => Promise<Response>

type RouteDefinition = {
  methods: readonly string[]
  handle: RouteHandler
}

function withRequestGuard(guard: RequestGuard, handle: RouteHandler): RouteHandler {
  return async (request, env) => {
    const response = guard(request)
    if (response) {
      return response
    }

    return await handle(request, env)
  }
}

const iosCertificateRateLimiter = createRateLimiter({
  limit: HEAVY_TOOL_RATE_LIMIT,
  maxEntries: HEAVY_TOOL_RATE_LIMIT_MAX_ENTRIES,
  windowMs: HEAVY_TOOL_RATE_LIMIT_WINDOW_MS,
})

const androidKeystoreRateLimiter = createRateLimiter({
  limit: HEAVY_TOOL_RATE_LIMIT,
  maxEntries: HEAVY_TOOL_RATE_LIMIT_MAX_ENTRIES,
  windowMs: HEAVY_TOOL_RATE_LIMIT_WINDOW_MS,
})

const iosUdidProfileRateLimiter = createRateLimiter({
  limit: HEAVY_TOOL_RATE_LIMIT,
  maxEntries: HEAVY_TOOL_RATE_LIMIT_MAX_ENTRIES,
  windowMs: HEAVY_TOOL_RATE_LIMIT_WINDOW_MS,
})

const deepLinkValidatorRateLimiter = createRateLimiter({
  limit: 20,
  maxEntries: HEAVY_TOOL_RATE_LIMIT_MAX_ENTRIES,
  windowMs: HEAVY_TOOL_RATE_LIMIT_WINDOW_MS,
  errorMessage: 'Too many deep-link validation requests from this IP. Wait a few minutes and try again.',
})

function isDisallowedValidationHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/\.$/, '')
  if (!lower || !lower.includes('.')) return true
  if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal') || lower.endsWith('.localhost')) return true
  // Block raw IPv4 / IPv6 literals to avoid private-network SSRF
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || lower.includes(':')) return true
  return false
}

function normalizeValidationDomain(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) throw new ToolInputError('Enter a domain name such as example.com.')
  if ((/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) || /^(?:javascript|data|mailto|tel|file):/i.test(trimmed)) {
    throw new ToolInputError('Only HTTPS domains can be validated for Universal Links and App Links.')
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  } catch {
    throw new ToolInputError('Enter a valid domain name such as example.com.')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ToolInputError('Only HTTPS domains can be validated for Universal Links and App Links.')
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new ToolInputError('Provide a plain hostname without credentials or custom ports.')
  }
  if (isDisallowedValidationHost(parsed.hostname)) {
    throw new ToolInputError('Enter a public domain name (localhost and raw IP addresses are not supported by Apple or Google).')
  }
  return parsed.hostname.toLowerCase()
}

async function readBoundedResponseText(response: Response, maxBytes: number): Promise<{ status: 'ok'; text: string } | { status: 'too_large' } | { status: 'error' }> {
  const declaredLength = Number(response.headers.get('content-length') || '0')
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    try {
      await response.body?.cancel()
    } catch {}
    return { status: 'too_large' }
  }
  if (!response.body) {
    return { status: 'ok', text: '' }
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: false })
  let total = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel()
        return { status: 'too_large' }
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
    return { status: 'ok', text }
  } catch {
    try {
      await reader.cancel()
    } catch {}
    return { status: 'error' }
  } finally {
    reader.releaseLock()
  }
}

async function probeWellKnownEndpoint(url: string): Promise<{
  url: string
  ok: boolean
  status: number
  redirected: boolean
  finalUrl: string
  contentType: string
  body: string | null
  error?: string
}> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  let currentUrl = url
  let redirected = false
  try {
    for (let hop = 0; hop < 4; hop += 1) {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'Capgo-DeepLink-Validator/1.0 (+https://capgo.app/tools/deep-link-validator/)',
        },
      })

      if (response.status >= 300 && response.status < 400) {
        try {
          await response.body?.cancel()
        } catch {}
        const location = response.headers.get('location')
        if (!location) {
          return {
            url,
            ok: false,
            status: response.status,
            redirected,
            finalUrl: currentUrl,
            contentType: response.headers.get('content-type') || '',
            body: null,
            error: 'Received a redirect without a Location header.',
          }
        }
        let nextUrl: URL
        try {
          nextUrl = new URL(location, currentUrl)
        } catch {
          return {
            url,
            ok: false,
            status: response.status,
            redirected: true,
            finalUrl: currentUrl,
            contentType: response.headers.get('content-type') || '',
            body: null,
            error: 'Received a redirect with an invalid Location header.',
          }
        }
        if (nextUrl.protocol !== 'https:' || nextUrl.port || isDisallowedValidationHost(nextUrl.hostname)) {
          return {
            url,
            ok: false,
            status: response.status,
            redirected: true,
            finalUrl: nextUrl.toString(),
            contentType: '',
            body: null,
            error: 'Redirected to a non-HTTPS or disallowed host.',
          }
        }
        redirected = true
        currentUrl = nextUrl.toString()
        continue
      }

      const contentType = response.headers.get('content-type') || ''
      const bounded = await readBoundedResponseText(response, 128 * 1024)
      if (bounded.status === 'too_large') {
        return {
          url,
          ok: false,
          status: response.status,
          redirected,
          finalUrl: currentUrl,
          contentType,
          body: null,
          error: 'Response body exceeds the 128 KB limit expected for AASA / assetlinks.json files.',
        }
      }
      if (bounded.status !== 'ok') {
        return {
          url,
          ok: false,
          status: response.status,
          redirected,
          finalUrl: currentUrl,
          contentType,
          body: null,
          error: 'Could not read response body from the remote server.',
        }
      }
      return {
        url,
        ok: response.ok,
        status: response.status,
        redirected,
        finalUrl: currentUrl,
        contentType,
        body: bounded.text,
      }
    }

    return {
      url,
      ok: false,
      status: 0,
      redirected: true,
      finalUrl: currentUrl,
      contentType: '',
      body: null,
      error: 'Too many redirects (more than 3 hops). Apple and Google require direct HTTPS delivery without redirect chains.',
    }
  } catch (error) {
    const isTimeout = controller.signal.aborted || (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError'))
    let errorMessage = 'Network request failed.'
    if (isTimeout) {
      errorMessage = 'Timed out after 8 seconds waiting for the remote server.'
    } else if (error instanceof Error) {
      errorMessage = error.message
    }
    return {
      url,
      ok: false,
      status: 0,
      redirected,
      finalUrl: currentUrl,
      contentType: '',
      body: null,
      error: errorMessage,
    }
  } finally {
    clearTimeout(timeout)
  }
}

async function handleDeepLinkValidator(request: Request): Promise<Response> {
  try {
    const parsed = await parseJsonBody(request)
    const domain = normalizeValidationDomain(typeof parsed.domain === 'string' ? parsed.domain : '')

    const [aasaWellKnown, aasaRoot, assetLinks] = await Promise.all([
      probeWellKnownEndpoint(`https://${domain}/.well-known/apple-app-site-association`),
      probeWellKnownEndpoint(`https://${domain}/apple-app-site-association`),
      probeWellKnownEndpoint(`https://${domain}/.well-known/assetlinks.json`),
    ])

    return new Response(
      JSON.stringify({
        domain,
        aasa: aasaWellKnown.ok ? aasaWellKnown : aasaRoot.ok ? aasaRoot : aasaWellKnown,
        aasaRootFallbackUsed: !aasaWellKnown.ok && aasaRoot.ok,
        assetLinks,
      }),
      { status: 200, headers: JSON_HEADERS },
    )
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return new Response(JSON.stringify({ error: error.message }), { status: 413, headers: JSON_HEADERS })
    }
    if (error instanceof ToolInputError || error instanceof SyntaxError) {
      return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: JSON_HEADERS })
    }
    return new Response(JSON.stringify({ error: 'Unable to validate deep-link files for this domain.' }), {
      status: 500,
      headers: JSON_HEADERS,
    })
  }
}

const toolRouteDefinitions: Record<string, RouteDefinition> = {
  '/api/tools/deep-link-validator': {
    methods: ['POST'],
    handle: withRequestGuard(deepLinkValidatorRateLimiter, async (request) => await handleDeepLinkValidator(request)),
  },
  '/api/tools/android-keystore-generator': {
    methods: ['POST'],
    handle: withRequestGuard(
      androidKeystoreRateLimiter,
      async (request) =>
        await handleSigningRequest(
          request,
          normalizeAndroidKeystoreInput,
          createAndroidKeystoreBundle,
          'Unable to validate the Android keystore request.',
          'Internal server error generating the Android keystore.',
          'Unexpected Android keystore generation failure',
        ),
    ),
  },
  '/api/tools/ios-certificate-generator': {
    methods: ['POST'],
    handle: withRequestGuard(
      iosCertificateRateLimiter,
      async (request) =>
        await handleSigningRequest(
          request,
          normalizeIosCertificateInput,
          createIosCertificateBundle,
          'Unable to validate the iOS certificate request.',
          'Internal server error generating the iOS certificate request.',
          'Unexpected iOS certificate generation failure',
        ),
    ),
  },
  '/api/tools/ios-udid-finder/profile': {
    methods: ['GET'],
    handle: withRequestGuard(iosUdidProfileRateLimiter, async (request, env) => await handleUdidProfile(request, env)),
  },
  '/api/tools/ios-udid-finder/callback': {
    methods: ['GET', 'POST'],
    handle: async (request) => await handleUdidCallback(request),
  },
  '/api/tools/ios-udid-finder/result': {
    methods: ['GET'],
    handle: async (request) => await handleUdidResult(request),
  },
}

export async function handleToolApiRequest(request: Request, env: ToolApiEnv, pathname = new URL(request.url).pathname): Promise<Response | null> {
  const route = toolRouteDefinitions[pathname]
  if (!route) return null
  if (!route.methods.includes(request.method)) return methodNotAllowed(route.methods)
  return await route.handle(request, env)
}
