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

async function readBoundedBytes(request: Request, maxBytes: number): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array(0)
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  let tooLarge = false
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      if (total + value.byteLength > maxBytes) {
        tooLarge = true
        break
      }
      chunks.push(value)
      total += value.byteLength
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (tooLarge) {
    throw new PayloadTooLargeError()
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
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
  const bytes = await readBoundedBytes(request, MAX_SIGNING_BODY_BYTES)
  const text = new TextDecoder().decode(bytes)
  const body = JSON.parse(text)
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

  let rawBytes: Uint8Array
  try {
    rawBytes = await readBoundedBytes(request, MAX_UDID_CALLBACK_BYTES)
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return webJson({ error: 'The device response payload is too large.' }, 413)
    }
    return webJson({ error: 'Unable to read the device response payload.' }, 400)
  }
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

const toolRouteDefinitions: Record<string, RouteDefinition> = {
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
