import { isNoindexHost } from './devHostNoindex'

// Shared with the translation writer: keep the existing R2 namespace so legacy pages are
// discovered immediately via fallback while per-page readiness manifests eliminate 8x R2 GETs.
export const TRANSLATION_CACHE_VERSION = '2026-10-22-deepseek-style-guides-v1'
export const TRANSLATED_LOCALES = ['de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh'] as const
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number]
export const TRANSLATION_SOURCE_REQUEST_HEADER = 'X-Capgo-Skip-AI-Crawler-Tracking'
export type TranslationStorePutOptions = {
  onlyIf?: {
    etagMatches?: string
    etagDoesNotMatch?: string
  }
  customMetadata?: Record<string, string>
}
export type TranslationStoreObject = {
  text(): Promise<string>
  etag?: string
  customMetadata?: Record<string, string>
  uploaded?: Date
}
export type TranslationStoreReader = {
  get(key: string): Promise<TranslationStoreObject | null>
  put?(key: string, value: string, options?: TranslationStorePutOptions): Promise<unknown>
  delete?(key: string): Promise<void>
}
export type TranslationReadinessManifest = {
  locales: string[]
  updatedAt: number
}
const RESPONSE_CACHE_SECONDS = 300
// Readiness changes only when a locale finishes translating or is purged, and capgo-translation
// updates the shared R2 manifest plus clears its own local cache on state changes. Caching the
// manifest read for 6 hours per POP (plus a 15-minute isolate cache) keeps R2 Class B reads low
// across 300+ POPs.
const READINESS_CACHE_SECONDS = 21_600
const ISOLATE_READINESS_TTL_MS = 15 * 60 * 1000
const ISOLATE_READINESS_MAX_ENTRIES = 2_000
// Worst-case concurrent finish across all translated locales plus concurrent reader backfills.
const READINESS_MANIFEST_UPDATE_ATTEMPTS = TRANSLATED_LOCALES.length + 2

type IsolateReadinessEntry = { locales: string[]; expiresAt: number }
const isolateReadinessByStore = new WeakMap<TranslationStoreReader, Map<string, IsolateReadinessEntry>>()

function isolateReadinessCache(store: TranslationStoreReader): Map<string, IsolateReadinessEntry> {
  let map = isolateReadinessByStore.get(store)
  if (!map) {
    map = new Map()
    isolateReadinessByStore.set(store, map)
  }
  return map
}

function readIsolateReadiness(store: TranslationStoreReader, cacheUrl: string, now = Date.now()): string[] | null {
  const map = isolateReadinessByStore.get(store)
  const entry = map?.get(cacheUrl)
  if (!entry) return null
  if (entry.expiresAt <= now) {
    map?.delete(cacheUrl)
    return null
  }
  return [...entry.locales]
}

function writeIsolateReadiness(store: TranslationStoreReader, cacheUrl: string, locales: readonly string[], now = Date.now()): void {
  const map = isolateReadinessCache(store)
  if (map.size >= ISOLATE_READINESS_MAX_ENTRIES && !map.has(cacheUrl)) {
    const oldestKey = map.keys().next().value
    if (oldestKey !== undefined) map.delete(oldestKey)
  }
  map.set(cacheUrl, { locales: [...locales], expiresAt: now + ISOLATE_READINESS_TTL_MS })
}

export function translationReadinessCacheKey(url: URL): Request {
  return new Request(`${url.origin}/__capgo-ready/${TRANSLATION_CACHE_VERSION}${translationBasePath(url.pathname)}`)
}

export function invalidateIsolateTranslationReadiness(store: TranslationStoreReader | undefined, url: URL): void {
  if (!store) return
  isolateReadinessByStore.get(store)?.delete(translationReadinessCacheKey(url).url)
}

export function translationBasePath(pathname: string): string {
  const path = pathname.replace(/^\/(?:en|de|es|fr|id|it|ja|ko|zh)(?=\/|$)/, '') || '/'
  return path.endsWith('/') ? path : `${path}/`
}

export function translationUrl(url: URL, locale: string): URL {
  const result = new URL(url.origin)
  const path = translationBasePath(url.pathname)
  result.pathname = locale === 'en' ? path : `/${locale}${path}`
  return result
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function storedTranslationPageKey(canonicalUrl: string, locale: string): Promise<string> {
  return `pages/${TRANSLATION_CACHE_VERSION}/${locale}/${await sha256Hex(canonicalUrl)}.json`
}

export async function translationReadinessManifestKey(url: URL): Promise<string> {
  return `readiness/${TRANSLATION_CACHE_VERSION}/${await sha256Hex(translationUrl(url, 'en').toString())}.json`
}

function normalizeReadyLocales(locales: Iterable<string>): string[] {
  const readySet = new Set(locales)
  return ['en', ...TRANSLATED_LOCALES.filter((locale) => readySet.has(locale))]
}

function parseReadinessManifest(value: unknown): string[] | null {
  if (!value || typeof value !== 'object') return null
  const manifest = value as Record<string, unknown>
  if (!Array.isArray(manifest.locales) || !manifest.locales.every((item): item is string => typeof item === 'string')) return null
  if (typeof manifest.updatedAt !== 'number' || !Number.isFinite(manifest.updatedAt)) return null
  return normalizeReadyLocales(manifest.locales)
}

function isPreconditionFailureError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const record = error as { status?: unknown; code?: unknown; message?: unknown }
  if (record.status === 412 || record.code === 10031) return true
  return typeof record.message === 'string' && /pre-?condition|412/i.test(record.message)
}

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i').exec(tag)?.[2]
}

function hasNoindexMeta(html: string): boolean {
  const tags = html.match(/<meta\b[^>]*>/gi) || []
  return tags.some((tag) => /^(?:robots|googlebot)$/i.test(attribute(tag, 'name') || '') && /noindex|none/i.test(attribute(tag, 'content') || ''))
}

export function isReadyTranslation(value: unknown, url: URL, locale: string): boolean {
  if (!value || typeof value !== 'object') return false
  const page = value as Record<string, unknown>
  if (page.cacheVersion !== TRANSLATION_CACHE_VERSION || page.locale !== locale || page.status !== 200 || page.bodyEncoding !== 'text' || typeof page.body !== 'string')
    return false
  if (!Array.isArray(page.headers)) return false
  const headers = new Headers(page.headers as [string, string][])
  if (!headers.get('content-type')?.includes('text/html') || headers.has('X-Capgo-Translation-Fallback') || /noindex|none/i.test(headers.get('X-Robots-Tag') || '')) return false
  const html = page.body
  if (attribute(html.match(/<html\b[^>]*>/i)?.[0] || '', 'lang') !== locale) return false
  const tags = html.match(/<(?:link|meta)\b[^>]*>/gi) || []
  if (tags.some((tag) => /^(?:robots|googlebot)$/i.test(attribute(tag, 'name') || '') && /noindex|none/i.test(attribute(tag, 'content') || ''))) return false
  return tags.some((tag) => attribute(tag, 'rel')?.toLowerCase() === 'canonical' && attribute(tag, 'href') === url.toString())
}

async function probeReadyTranslationLocales(
  store: TranslationStoreReader,
  url: URL,
  knownLocale?: { locale: TranslatedLocale; ready: boolean },
): Promise<{ locales: string[]; failed: boolean }> {
  let failed = false
  const ready = await Promise.all(
    TRANSLATED_LOCALES.map(async (locale) => {
      if (knownLocale?.locale === locale) return knownLocale.ready ? locale : null
      try {
        const localized = translationUrl(url, locale)
        const object = await store.get(await storedTranslationPageKey(localized.toString(), locale))
        return object && isReadyTranslation(JSON.parse(await object.text()), localized, locale) ? locale : null
      } catch {
        failed = true
        return null
      }
    }),
  )
  return {
    locales: ['en', ...ready.filter((locale): locale is TranslatedLocale => locale !== null)],
    failed,
  }
}

function manifestWriteOptions(existingObject: TranslationStoreObject | null): TranslationStorePutOptions | undefined {
  if (!existingObject) return { onlyIf: { etagDoesNotMatch: '*' } }
  return existingObject.etag ? { onlyIf: { etagMatches: existingObject.etag } } : undefined
}

async function parseStoredReadinessManifest(object: TranslationStoreObject | null): Promise<string[] | null> {
  if (!object) return null
  try {
    return parseReadinessManifest(JSON.parse(await object.text()))
  } catch {
    return null
  }
}

async function computeNextManifestLocales(
  store: TranslationStoreReader,
  url: URL,
  existingLocales: string[] | null,
  locale: TranslatedLocale,
  ready: boolean,
  createIfMissing: boolean,
): Promise<string[] | null> {
  if (existingLocales) {
    if (existingLocales.includes(locale) === ready) return null
    const updated = new Set(existingLocales)
    if (ready) updated.add(locale)
    else updated.delete(locale)
    return normalizeReadyLocales(updated)
  }
  if (!createIfMissing) return null
  const probed = await probeReadyTranslationLocales(store, url, { locale, ready })
  if (probed.failed) {
    throw new Error(`Translation readiness probe failed while updating manifest for ${url.pathname}`)
  }
  return probed.locales
}

async function putReadinessManifestConditional(
  store: TranslationStoreReader,
  manifestKey: string,
  locales: readonly string[],
  options?: TranslationStorePutOptions,
): Promise<boolean> {
  if (!store.put) return false
  const payload: TranslationReadinessManifest = {
    locales: normalizeReadyLocales(locales),
    updatedAt: Date.now(),
  }
  try {
    const result = await store.put(manifestKey, JSON.stringify(payload), options)
    // Cloudflare R2 returns `null` when an `onlyIf` precondition fails (concurrent write).
    return result !== null
  } catch (error) {
    if (isPreconditionFailureError(error)) return false
    throw error
  }
}

async function readCachedReadiness(store: TranslationStoreReader, key: Request, cache?: Cache): Promise<string[] | null> {
  const isolateHit = readIsolateReadiness(store, key.url)
  if (isolateHit) return isolateHit
  try {
    const cached = await cache?.match(key)
    if (!cached) return null
    const locales = (await cached.json()) as string[]
    writeIsolateReadiness(store, key.url, locales)
    return locales
  } catch {
    /* Cache availability must not affect page availability. */
    return null
  }
}

async function cacheReadinessLocales(store: TranslationStoreReader, key: Request, locales: readonly string[], cache?: Cache): Promise<void> {
  writeIsolateReadiness(store, key.url, locales)
  await cache?.put(key, new Response(JSON.stringify(locales), { headers: { 'Cache-Control': `public, max-age=${READINESS_CACHE_SECONDS}` } })).catch(() => {})
}

async function backfillReadinessManifest(
  store: TranslationStoreReader,
  manifestKey: string,
  manifestObject: TranslationStoreObject | null,
  locales: readonly string[],
): Promise<void> {
  if (!store.put) return
  const backfillOptions = manifestWriteOptions(manifestObject)
  if (backfillOptions) {
    await putReadinessManifestConditional(store, manifestKey, locales, backfillOptions).catch(() => {})
  }
}

/**
 * Race-safe read-modify-write for the per-page R2 readiness manifest.
 *
 * Uses R2 conditional puts (`onlyIf: { etagDoesNotMatch: '*' }` on creation and
 * `onlyIf: { etagMatches: etag }` on update) with a retry loop so concurrent queue
 * consumers finishing different locales for the same URL cannot overwrite each other's
 * updates. When a manifest does not yet exist (including on removals/purges), the
 * remaining 7 locales are probed once and the authoritative manifest is written so an
 * overlapping cold reader backfill (`etagDoesNotMatch: '*'`) cannot resurrect a purged
 * locale. When a locale is already reflected in an existing manifest, zero R2 PUTs are
 * issued.
 */
export async function updateTranslationReadinessManifest(
  store: TranslationStoreReader | undefined,
  url: URL,
  locale: TranslatedLocale,
  ready: boolean,
  options?: { createIfMissing?: boolean },
): Promise<boolean> {
  if (!store?.put) return false
  const createIfMissing = options?.createIfMissing ?? true
  const manifestKey = await translationReadinessManifestKey(url)

  for (let attempt = 0; attempt < READINESS_MANIFEST_UPDATE_ATTEMPTS; attempt += 1) {
    const existingObject = await store.get(manifestKey)
    const existingLocales = await parseStoredReadinessManifest(existingObject)
    const nextLocales = await computeNextManifestLocales(store, url, existingLocales, locale, ready, createIfMissing)
    if (!nextLocales) return false

    const wrote = await putReadinessManifestConditional(store, manifestKey, nextLocales, manifestWriteOptions(existingObject))
    if (wrote) return true
  }

  throw new Error(`Translation readiness manifest update exhausted retries for ${url.pathname}`)
}

/** Sitemap expansion only: one manifest GET per URL, never the 8-locale page probe (too slow at ~1k URLs). */
export async function readyLocalesForSitemapListing(store: TranslationStoreReader | undefined, url: URL): Promise<string[]> {
  if (!store) return ['en']
  const manifestKey = await translationReadinessManifestKey(url)
  const manifestObject = await store.get(manifestKey)
  if (!manifestObject) return ['en']
  let raw: string
  try {
    raw = await manifestObject.text()
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error))
  }
  try {
    const manifestLocales = parseReadinessManifest(JSON.parse(raw))
    return manifestLocales ?? ['en']
  } catch {
    return ['en']
  }
}

export async function readyTranslationLocales(store: TranslationStoreReader | undefined, url: URL, cache?: Cache): Promise<string[]> {
  if (!store) return ['en']
  const key = translationReadinessCacheKey(url)
  const cached = await readCachedReadiness(store, key, cache)
  if (cached) return cached

  // Fast path: 1 tiny R2 manifest GET instead of 8 full-page HTML JSON GETs.
  const manifestKey = await translationReadinessManifestKey(url)
  let manifestObject: TranslationStoreObject | null = null
  try {
    manifestObject = await store.get(manifestKey)
  } catch {
    // Fail closed on a storage outage without caching or issuing 8 more doomed R2 GETs.
    return ['en']
  }

  const manifestLocales = await parseStoredReadinessManifest(manifestObject)
  if (manifestLocales) {
    await cacheReadinessLocales(store, key, manifestLocales, cache)
    return manifestLocales
  }

  // Cold/legacy fallback before a page's first manifest write: probe all 8 locales once and
  // lazily backfill the manifest with `etagDoesNotMatch: '*'` so concurrent writer updates
  // cannot be overwritten. One Class A PUT pays for itself after ~2 POP misses.
  const { locales, failed } = await probeReadyTranslationLocales(store, url)
  // Fail closed on a storage error, but retry quickly instead of caching an outage.
  if (!failed) {
    await cacheReadinessLocales(store, key, locales, cache)
    await backfillReadinessManifest(store, manifestKey, manifestObject, locales)
  }
  return locales
}

export function rewriteReadyAlternates(html: string, url: URL, locales: readonly string[]): string {
  const clean = html.replace(/<link\b[^>]*>/gi, (tag) => (attribute(tag, 'hreflang') ? '' : tag))
  const links = [...locales, 'x-default']
    .map((locale) => {
      const href = translationUrl(url, locale === 'x-default' ? 'en' : locale)
        .toString()
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
      return `<link rel="alternate" hreflang="${locale}" href="${href}" />`
    })
    .join('\n')
  return clean.replace(/<\/head\s*>/i, `${links}\n</head>`)
}

export async function withTranslationReadiness(request: Request, response: Response, store?: TranslationStoreReader, cache?: Cache): Promise<Response> {
  if (
    request.headers.get(TRANSLATION_SOURCE_REQUEST_HEADER) === '1' ||
    request.method !== 'GET' ||
    response.status !== 200 ||
    !response.headers.get('Content-Type')?.includes('text/html') ||
    /noindex|none/i.test(response.headers.get('X-Robots-Tag') || '')
  )
    return response
  let url = new URL(request.url)
  if (isNoindexHost(url.hostname)) return response
  const html = await response.text()
  if (hasNoindexMeta(html)) {
    return new Response(html, { status: response.status, statusText: response.statusText, headers: response.headers })
  }
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find((tag) => attribute(tag, 'rel')?.toLowerCase() === 'canonical')
  const canonical = canonicalTag && attribute(canonicalTag, 'href')
  if (canonical) {
    try {
      const canonicalUrl = new URL(canonical, url)
      if (canonicalUrl.origin === url.origin) url = canonicalUrl
    } catch {
      /* Keep the requested path when source metadata is malformed. */
    }
  }
  const locales = await readyTranslationLocales(store, url, cache)
  const headers = new Headers(response.headers)
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Last-Modified']) headers.delete(name)
  if (!/private|no-store/i.test(headers.get('Cache-Control') || '')) headers.set('Cache-Control', `public, max-age=${RESPONSE_CACHE_SECONDS}`)
  return new Response(rewriteReadyAlternates(html, url, locales), { status: response.status, headers })
}
