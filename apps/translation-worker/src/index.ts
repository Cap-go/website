import { trackAICrawlerResponse } from '@datafast/ai-crawl'
import { withAffonsoClick, type AffonsoEnv } from '../../shared/affonso'
import { resolveAppleRejectionStoriesPathRedirect } from '../../shared/appleRejectionStoriesPathRedirect'
import { resolveTranslationContexts as lookupTranslationContexts } from '../../shared/copy/translationContextLookup'
import { withDevHostNoindex } from '../../shared/devHostNoindex'
import { translatedTextAdvertisesRefundGuaranteeMarketing } from '../../shared/forbiddenRefundGuaranteePatterns'
import { isGonePath } from '../../shared/gonePaths'
import { AGENT_DIRECTORY_HEADER, resolveLegacyPathRedirect } from '../../shared/legacyPathRedirects'
import { withOfferCopy } from '../../shared/offerCopy'
import { languageLinkSearch, normalizedTranslationSearchParams } from '../../shared/translationQueryParams'
import {
  TRANSLATION_CACHE_VERSION,
  invalidateIsolateTranslationReadiness,
  isReadyTranslation,
  readyTranslationLocales,
  rewriteReadyAlternates,
  storedTranslationPageKey,
  translationReadinessCacheKey,
  translationUrl,
  updateTranslationReadinessManifest,
  type TranslationStorePutOptions,
} from '../../shared/translationReadiness'
import { localeNames } from '../../web/src/services/locale'
import { withPricingExperiment, type PricingExperimentEnv } from '../../web/src/worker/pricing-experiment'
import { translationStyleGuide } from './style-guides'

const SUPPORTED_LOCALES = ['de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh'] as const

type Locale = (typeof SUPPORTED_LOCALES)[number]

type AiMessage = {
  role: 'system' | 'user'
  content: string
}

type AiBinding = {
  run(
    model: string,
    input: {
      messages: AiMessage[]
      temperature?: number
      max_tokens?: number
      response_format?: unknown
      chat_template_kwargs?: { enable_thinking: boolean }
      reasoning_effort?: 'none'
    },
  ): Promise<unknown>
}

type WorkerService = {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

type TranslationQueueReason = 'miss' | 'stale' | 'continue'

type TranslationJob = {
  url: string
  locale: Locale
  cacheVersion: string
  reason: TranslationQueueReason
  sourceHash?: string
  priority?: boolean
  jobId?: string
  attemptId?: string
  deferUntil?: number
}

type QueueBinding<T> = {
  send(message: T, options?: QueueRetryOptions): Promise<void>
}

type DurableObjectStorageBinding = {
  get<T = unknown>(key: string): Promise<T | undefined>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<boolean>
}

type DurableObjectStateBinding = {
  storage: DurableObjectStorageBinding
}

type DurableObjectStubBinding = {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

type DurableObjectNamespaceBinding = {
  idFromName(name: string): unknown
  get(id: unknown): DurableObjectStubBinding
}

type QueueRetryOptions = {
  delaySeconds?: number
}

type QueueMessage<T> = {
  readonly id?: string
  readonly body: T
  readonly attempts?: number
  retry?: (options?: QueueRetryOptions) => void
}

type MessageBatch<T> = {
  readonly messages: readonly QueueMessage<T>[]
}

type R2ObjectBody = {
  text(): Promise<string>
  etag?: string
}

type R2BucketBinding = {
  get(key: string): Promise<R2ObjectBody | null>
  put(key: string, value: string, options?: TranslationStorePutOptions): Promise<unknown>
  delete(key: string): Promise<void>
}

type SourceHtmlResult = { type: 'response'; response: Response } | { type: 'html'; originResponse: Response; sourceHtml: string }

interface Env extends AffonsoEnv, PricingExperimentEnv {
  AI: AiBinding
  WEB: WorkerService
  DOCS: WorkerService
  TRANSLATION_QUEUE: QueueBinding<TranslationJob>
  TRANSLATION_PRIORITY_QUEUE?: QueueBinding<TranslationJob>
  TRANSLATION_COORDINATOR?: DurableObjectNamespaceBinding
  TRANSLATION_STORE: R2BucketBinding
  TRANSLATION_MODEL?: string
  TRANSLATION_REVIEW_MODEL?: string
  TRANSLATION_TEST_MODE?: string
  TRANSLATION_DAILY_AI_CALL_LIMIT?: string
  TRANSLATION_DAILY_AI_TOKEN_LIMIT?: string
}

declare global {
  interface CacheStorage {
    readonly default: Cache
  }

  interface HTMLRewriterElement {
    prepend(content: string, contentOptions?: { html?: boolean }): HTMLRewriterElement
    setAttribute(name: string, value: string): HTMLRewriterElement
    removeAttribute(name: string): HTMLRewriterElement
  }

  interface HTMLRewriterElementContentHandlers {
    element?(element: HTMLRewriterElement): void | Promise<void>
  }

  class HTMLRewriter {
    on(selector: string, handlers: HTMLRewriterElementContentHandlers): HTMLRewriter
    transform(response: Response): Response
  }
}

type Segment = {
  text: string
  leading: string
  trailing: string
  mode: 'text' | 'attribute'
  inBody: boolean
  quote?: string
  anchorPath?: string
}

type HtmlPart = string | { segmentIndex: number }
type PartialTranslationState = {
  cacheVersion: string
  locale: Locale
  sourceHash: string
  batchCount: number
  translatedBatches: string[][]
  updatedAt: number
  // Page memory collected by earlier jobs, so the final stored page keeps all of it.
  memory?: Record<string, string>
}
type StoredTranslatedResponse = {
  cacheVersion: string
  locale: Locale
  sourceHash?: string
  translatedAt: number
  status: number
  statusText: string
  headers: [string, string][]
  bodyEncoding: 'text' | 'base64'
  body: string
  // Translations this page used, keyed by memory entry name. A rebuild after a deploy that
  // only changed markup reads them here in one R2 read instead of one read per segment.
  memory?: Record<string, string>
}
type AttributeMatch = {
  name: string
  quote: string
  value: string
  start: number
  valueStart: number
  valueEnd: number
  end: number
}
type TranslationCoordinatorRecord = {
  cacheVersion: string
  locale: Locale
  url: string
  reason: TranslationQueueReason
  priority: boolean
  pendingUntil: number
  jobId?: string
  attemptId?: string
  activeUntil?: number
  completed?: boolean
  deferredUntil?: number
  sourceHash?: string
}
type WorkerExecutionContext = {
  waitUntil(promise: Promise<unknown>): void
}

const DATAFAST_WEBSITE_ID = 'dfid_hu0aLqOvk52g6hykzIZei'
const SKIP_AI_CRAWLER_TRACKING_HEADER = 'X-Capgo-Skip-AI-Crawler-Tracking'

function trackAICrawler(request: Request, response: Response, ctx?: WorkerExecutionContext): Response {
  trackAICrawlerResponse(request, response, ctx, { websiteId: DATAFAST_WEBSITE_ID })
  return response
}
const DEFAULT_LOCALE = 'en'
const ALL_LOCALES = [DEFAULT_LOCALE, ...SUPPORTED_LOCALES] as const
// DeepSeek V4.1 Flash (Workers AI catalog: created 2026-10-17, no planned deprecation) drafts
// with reasoning_effort='none' (verified 0 thinking tokens). An optional TRANSLATION_REVIEW_MODEL
// can review the drafts against the style guide; production leaves it unset to keep Workers AI cost down.
// Replaced Qwen 3.8 27B (created 2026-08-17, >3 months old, $0.45/$3.20 per M tokens) with
// DeepSeek V4.1 Flash ($0.30/M input, $0.006/M cached input, $1.20/M output).
// Override with TRANSLATION_MODEL.
const DEFAULT_MODEL = '@cf/deepseek-ai/deepseek-v4.1-flash-1017'
// Hard daily Workers AI circuit breaker defaults so a deploy storm or bug can never
// burn $10+/day. Larger batches (60 items / 9k chars) preserve the same daily segment
// throughput with fewer fixed-prompt calls. Override with TRANSLATION_DAILY_AI_CALL_LIMIT /
// TRANSLATION_DAILY_AI_TOKEN_LIMIT (set to "0" to disable a limit).
const DEFAULT_DAILY_AI_CALL_LIMIT = 1_000
const DEFAULT_DAILY_AI_TOKEN_LIMIT = 4_000_000
const DAILY_AI_BUDGET_COORDINATOR_NAME = '__daily_ai_budget__'
// Cache known budget exhaustion in isolate + POP Cache API so doomed queue jobs and bot misses
// short-circuit before hitting DO or probing hundreds of R2 segment keys. Bounded to 30 minutes
// (and never past UTC reset, and keyed by day+limits) so raising limits takes effect immediately.
const BUDGET_EXHAUSTED_CACHE_SECONDS = 30 * 60
const BUDGET_AVAILABLE_ISOLATE_MS = 5 * 60 * 1000
// Immutable content-addressed translation memory entries can safely be cached at the POP edge.
const MEMORY_EDGE_CACHE_SECONDS = 24 * 60 * 60
const MISS_EDGE_CACHE_SECONDS = 10 * 60
// Negative cache for R2 page misses prevents bot bursts from hammering R2 GETs while a job runs.
const PAGE_R2_MISS_CACHE_SECONDS = 5 * 60
const BUDGET_EXHAUSTED_R2_MISS_CACHE_SECONDS = 15 * 60
const PARTIAL_STATE_CHECKPOINT_MS = 60 * 1000
const MEMORY_LOOKUP_CONCURRENCY = 32
const BUDGET_EXHAUSTED_MEMORY_LOOKUP_CONCURRENCY = 4
// Hybrid reasoning models think before answering by default. Translation does not need
// it (same benchmark score, a fraction of the latency); the optional review pass checks the draft without it.
const THINKING_MODEL_PREFIXES = ['@cf/deepseek-ai/deepseek-v4', '@cf/google/gemma-4', '@cf/qwen/qwen3', '@cf/zai-org/glm-'] as const
// Content changes are detected via sourceHash on every source freshness check; FRESH_MS only
// controls periodic renewal of unchanged pages/redirects, so 7 days avoids daily R2 PUT churn.
const FRESH_MS = 7 * 24 * 60 * 60 * 1000
const CACHE_KEEP_SECONDS = 7 * 24 * 60 * 60
// caches.default is per datacenter while queue jobs run in whatever datacenter picks
// them up. Keep edge copies at 6 hours so warm POPs avoid frequent R2 GETs; when a source check
// detects a changed sourceHash, serveTranslatedCachedPage checks R2 immediately for a fresher copy.
const EDGE_CACHE_SECONDS = 6 * 60 * 60
const TRANSLATION_SOURCE_CHECK_SECONDS = 2 * 60 * 60
// Back off edge freshness checks while the coordinator has budget-deferred the page (no false pending marker).
const TRANSLATION_COORDINATOR_DEFER_BACKOFF_SECONDS = 5 * 60
const TRANSLATION_PENDING_SECONDS = 10 * 60
const TRANSLATION_RETRY_SECONDS = 5
// Queue retention is 96 hours. Keep deduplication (and completed-job tombstones)
// beyond that window; requests must not multiply jobs while the queue is delayed.
const TRANSLATION_COORDINATOR_PENDING_MS = 97 * 60 * 60 * 1000
// Longer than the queue consumer's 15-minute wall time, recoverable after a crash.
const TRANSLATION_JOB_LEASE_MS = 20 * 60 * 1000
// Translation memory: every translated segment is stored in R2 by a hash of its text
// and context, so a page edit only sends new or edited segments to Workers AI, and the
// header, footer and other repeated copy are translated once for the whole site.
// Bump this when the prompt or style guides change, or a model swap should replace
// existing translations, to translate everything again. A model swap alone does not
// need a bump: stored segments stay, only new or edited copy uses the new model.
const TRANSLATION_MEMORY_VERSION = '2026-10-25-style-guides-v4'
// Changes the source hash, preserving old pages while a queued refresh rebuilds
// from memory. Only segments invalidated by placeholder/script guards need new AI calls.
const TRANSLATION_RENDER_VERSION = '2026-12-15-pricing-refund-copy-v1'
const TRANSLATION_CHECKED_AT_HEADER = 'X-Capgo-Translation-Checked-At'
const TRANSLATION_MEMORY_ISOLATE_ENTRIES = 5_000
// A segment whose output is a fallback (English kept, unreviewed draft) gets a miss record
// so it is not sent to Workers AI on every refresh of every page that contains it. It is
// retried after TRANSLATION_MISS_RETRY_MS, at most TRANSLATION_MISS_MAX_ATTEMPTS times, then
// the fallback is served until TRANSLATION_MEMORY_VERSION is bumped or the record is deleted.
const TRANSLATION_MISS_RETRY_MS = 7 * 24 * 60 * 60 * 1000
const TRANSLATION_MISS_MAX_ATTEMPTS = 2
const NAV_GUARD_PATHS = ['/pricing/', '/blog/', '/enterprise/'] as const
const NAV_PATH_EXPECTED_SOURCES: Record<(typeof NAV_GUARD_PATHS)[number], ReadonlySet<string>> = {
  '/pricing/': new Set(['Pricing']),
  '/blog/': new Set(['Blog']),
  '/enterprise/': new Set(['Enterprise']),
}
// Spanish, French, German, Italian, and Indonesian headings routinely run 30-50% longer than English.
// Short UI copy has its own word-count guard, so this ratio only limits longer body text.
const TRANSLATION_LENGTH_MAX_RATIO = 1.5
const TRANSLATION_LENGTH_MIN_RATIO = 0.7
const TRANSLATION_WORD_COUNT_MAX_DELTA = 3
const TRANSLATION_WORD_COUNT_MAX_SOURCE_WORDS = 24
const TRANSLATION_WORD_COUNT_RETRIES = 1
const TRANSLATION_WORD_COUNT_ATTEMPTS = TRANSLATION_WORD_COUNT_RETRIES + 1
const TRANSLATION_SOURCE_HASH_HEADER = 'X-Capgo-Translation-Source-Hash'
const TRANSLATION_SCRIPTS_HEADER = 'X-Capgo-Translation-Scripts'
const CLIENT_NO_STORE = 'no-store, max-age=0, must-revalidate'
// Same-origin rules file served by this worker. Cloudflare Speed Brain adds
// `Speculation-Rules: "/cdn-cgi/speculation"` unless the response already has that
// header. Chrome then prefetches links on mousedown. Prefetches of Worker routes
// get 503 "prefetch refused: disabled for worker requests", and Chromium aborts the
// real click navigation that was joined to that prefetch. An empty ruleset keeps
// Speed Brain from replacing the header.
// https://developers.cloudflare.com/speed/optimization/content/speed-brain/
const SPEED_BRAIN_RULES_PATH = '/speculation-rules.json'
const EXECUTABLE_SCRIPT_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'])
const WORKER_OWNED_SCRIPT_IDS = new Set(['capgo-edge-language-selector-hash'])
const MAX_HTML_BYTES = 1_500_000
// Long text is split into chunks of at most MAX_BATCH_CHARS. Changing it changes those
// chunks, so their translation-memory keys, and would retranslate every long paragraph.
const MAX_BATCH_CHARS = 1_500
// One Workers AI call carries up to this much text. Every call resends the full system
// prompt and style guide (most of the input tokens), so fewer, larger calls cost less.
const MAX_AI_BATCH_CHARS = 9_000
const MAX_BATCH_ITEMS = 60
const TRANSLATION_BATCHES_PER_QUEUE_JOB = 96
const TRANSLATION_MODEL_ATTEMPTS = 3
const TRANSLATION_SINGLE_TEXT_ATTEMPTS = 2
const TRANSLATION_QUEUE_RETRY_DELAY_SECONDS = 60
// Must match apps/translation-worker/cloudflare.config.ts queue maxRetries (3) + the initial delivery.
const TRANSLATION_QUEUE_MAX_DELIVERIES = 4
// Cloudflare Queues allow delaying retries by up to 24 hours per message.
const TRANSLATION_QUEUE_MAX_RETRY_DELAY_SECONDS = 86_400
const AI_OUTPUT_PREVIEW_CHARS = 240
const TRANSLATION_TEST_ROUTE_PREFIX = '/__translation-test__'
// A placeholder left after restore belongs to another segment or was corrupted by the model
// (e.g. "CAPGO_KEEP_0", "_CAPGO_KEEP_0_", "__CAPGO__", "__KEEP_0__", "＿＿CAPGO_KEEP_0＿＿")
// and must never reach the page or translation memory.
const STRAY_PLACEHOLDER_PATTERN = /__CAPGO_KEEP_\d+__/
const STRAY_PLACEHOLDER_GLOBAL_PATTERN = /__CAPGO_KEEP_\d+__/g
// Matches intact, stripped-underscore, padded, fullwidth, truncated, or mutated placeholder forms
// without matching normal English prose ("Capgo keep live updates") or JS identifiers ("__capgoGet...").
// Split into small linear-time patterns (after normalizing fullwidth "＿" to "_") to avoid regex backtracking.
const CORRUPTED_PLACEHOLDER_PATTERNS = [
  /CAPGO_+KEEP(?:_*\d+)?/i,
  /\bCAPGO[\s-]+KEEP[\s-]*\d+\b/i,
  /__CAPGO(?![a-z0-9])/i,
  /(?<![a-z0-9])CAPGO__/i,
  /(?<![a-z0-9])_CAPGO_(?![a-z0-9])/i,
  /_KEEP_*\d+/i,
  /\b(?:KEEP|CAPGO)_\d+\b/i,
] as const

function matchesCorruptedPlaceholder(value: string): boolean {
  const normalized = value.replaceAll('＿', '_')
  return CORRUPTED_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(normalized))
}
const SCRIPT_PATTERNS = {
  han: /\p{Script=Han}/u,
  hiragana: /\p{Script=Hiragana}/u,
  katakana: /\p{Script=Katakana}/u,
  hangul: /\p{Script=Hangul}/u,
  cyrillic: /\p{Script=Cyrillic}/u,
} as const
type DisallowedScript = keyof typeof SCRIPT_PATTERNS
const DISALLOWED_SCRIPTS_BY_LOCALE: Record<Locale, readonly DisallowedScript[]> = {
  de: ['han', 'hiragana', 'katakana', 'hangul', 'cyrillic'],
  es: ['han', 'hiragana', 'katakana', 'hangul', 'cyrillic'],
  fr: ['han', 'hiragana', 'katakana', 'hangul', 'cyrillic'],
  id: ['han', 'hiragana', 'katakana', 'hangul', 'cyrillic'],
  it: ['han', 'hiragana', 'katakana', 'hangul', 'cyrillic'],
  ko: ['han', 'hiragana', 'katakana', 'cyrillic'],
  ja: ['hangul', 'cyrillic'],
  zh: ['hiragana', 'katakana', 'hangul', 'cyrillic'],
}
const PROTECTED_TRANSLATION_TOKENS = ['Live Update', 'Cloudflare', 'Capacitor', 'GitHub', 'Capgo', 'code', 'API', 'SDK', 'CLI', 'npm', 'bun'] as const
// Product names matched with exact case: "Native Build" is the product, "native build" is generic copy.
const CASE_SENSITIVE_PROTECTED_TRANSLATION_TOKENS = ['Native Build'] as const
// Kept whole so the model never sees half a command: Capgo CLI commands with their
// subcommands and flags ("npx @capgo/cli@latest bundle upload --channel production",
// "capgo build init --platform ios"), then any npm package name (@capgo/capacitor-updater).
// Subcommands come from the CLI's command list, so prose after a command is not swallowed.
const CAPGO_CLI_WORDS =
  'ios-provisioning|sync-ios-version|members-invite|members-remove|compatibility|currentBundle|notifications|members-role|organisation|organization|credentials|releaseType|apple-key|star-all|versions|account|channel|cleanup|decrypt|encrypt|members|metrics|migrate|observe|prescan|promote|request|setting|summary|bundle|create|delete|device|doctor|events|export|get-qr|manage|needed|routes|update|upload|whoami|build|clear|debug|login|probe|setup|init|list|save|star|add|app|get|key|mcp|run|set|zip'
const PROTECTED_TRANSLATION_PATTERNS = [
  new RegExp(`(?:(?:npx|bunx) )?(?:@capgo/cli(?:@[\\w.-]+)?|capgo)(?: (?:${CAPGO_CLI_WORDS})(?![\\w-]))+(?: --?[a-zA-Z][\\w-]*(?:[ =](?!-)[\\w.|/@:-]+)?)*`, 'y'),
  /@[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*(?:@[\w.-]+)?/y,
]

const LANGUAGE_NAMES: Record<Locale, string> = {
  de: 'German',
  es: 'Spanish',
  fr: 'French',
  id: 'Indonesian',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Simplified Chinese',
}

const COMPACT_TRANSLATION_TARGETS = new Set<string>(['ja', 'ko', 'zh', LANGUAGE_NAMES.ja, LANGUAGE_NAMES.ko, LANGUAGE_NAMES.zh])

const LANGUAGE_FLAG_ENTITIES: Record<string, string> = {
  de: '&#127465;&#127466;',
  en: '&#127482;&#127480;',
  es: '&#127466;&#127480;',
  fr: '&#127467;&#127479;',
  id: '&#127470;&#127465;',
  it: '&#127470;&#127481;',
  ja: '&#127471;&#127477;',
  ko: '&#127472;&#127479;',
  zh: '&#127464;&#127475;',
}

const SKIP_TEXT_TAGS = new Set(['script', 'style', 'svg', 'pre', 'code', 'kbd', 'samp', 'textarea'])
const RAW_TEXT_SKIP_TAGS = new Set(['script', 'style', 'textarea'])
const LANGUAGE_SELECTOR_SKIP_IDS = new Set(['language-dropdown-button', 'language-dropdown', 'language-menu'])
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const TRANSLATABLE_META = new Set(['description', 'keywords', 'title', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description', 'twitter:image:alt'])
const SEO_DESCRIPTION_META_KEYS = new Set(['description', 'og:description', 'twitter:description'])
const SEO_DESCRIPTION_MIN_LENGTH = 120
const SEO_DESCRIPTION_MAX_LENGTH = 159
const TRANSLATABLE_ATTRIBUTES = new Set(['alt', 'aria-label', 'placeholder', 'title'])
const STATIC_PREFIXES = [
  '/_astro/',
  '/_docs/',
  '/api/',
  '/assets/',
  '/favicon',
  '/fonts/',
  '/icons/',
  '/images/',
  '/robots.txt',
  '/site.webmanifest',
  '/sitemap',
  '/docs-sitemap',
  '/llms',
  '/status.json',
  '/sponsors.json',
  '/live-update-metrics.json',
  '/builder-metrics.json',
  '/builder-variants.json',
  '/featured',
]
function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const HTML_ENTITY_CHARACTERS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'" }

// Segments are read from the page as raw HTML, so their text still carries entities such as `&amp;`.
// A model may hand them back as is or as plain characters. Decoding once before the renderer escapes
// again keeps both shapes from being published as a visible `&amp;amp;` or `&amp;gt;`.
function decodeHtmlEntities(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos|#39|#x27);/gi, (match, name: string) => HTML_ENTITY_CHARACTERS[name.toLowerCase()] ?? match)
}

function resolveTranslationContexts(texts: readonly string[]): Array<string | undefined> {
  return lookupTranslationContexts(texts.map(decodeHtmlEntities))
}

function escapeHtmlAttribute(value: string, quote = '"'): string {
  const escaped = escapeHtmlText(value)
  return quote === "'" ? escaped.replace(/'/g, '&#39;') : escaped.replace(/"/g, '&quot;')
}

function normalizePathname(pathname: string): string {
  if (!pathname.startsWith('/')) return `/${pathname}`
  return pathname
}

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\n' || char === '\r' || char === '\t' || char === '\f'
}

function hasAsciiLetter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return true
  }
  return false
}

function isNameChar(char: string): boolean {
  const code = char.charCodeAt(0)
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 48 && code <= 57) || char === '_' || char === ':' || char === '.' || char === '-'
}

function isTagNameBoundary(char: string): boolean {
  return char === '' || char === '>' || char === '/' || isWhitespace(char)
}

function textCoreBounds(value: string): { start: number; end: number } {
  let start = 0
  let end = value.length

  while (start < end && isWhitespace(value[start])) start += 1
  while (end > start && isWhitespace(value[end - 1])) end -= 1

  return { start, end }
}

function stripLocalePrefix(pathname: string): string {
  for (const locale of ALL_LOCALES) {
    if (pathname === `/${locale}`) return '/'
    if (pathname.startsWith(`/${locale}/`)) return pathname.slice(locale.length + 1) || '/'
  }
  return pathname
}

function extractLocale(pathname: string): Locale | null {
  const firstSegment = pathname.split('/')[1]
  return SUPPORTED_LOCALES.includes(firstSegment as Locale) ? (firstSegment as Locale) : null
}

function isSupportedLocale(value: string): value is Locale {
  return SUPPORTED_LOCALES.includes(value as Locale)
}

function localizedPath(basePath: string, locale: string): string {
  const normalizedBasePath = normalizePathname(stripLocalePrefix(basePath))
  if (locale === DEFAULT_LOCALE) return normalizedBasePath
  return normalizedBasePath === '/' ? `/${locale}/` : `/${locale}${normalizedBasePath}`
}
function localizedAbsoluteUrl(requestUrl: URL, locale: string, basePath: string): string {
  const url = new URL(requestUrl)
  url.pathname = localizedPath(basePath, locale)
  url.search = ''
  return url.toString()
}

function rewriteRedirectPath(pathname: string): string {
  const appleRejectionTarget = resolveAppleRejectionStoriesPathRedirect(pathname)
  if (appleRejectionTarget) return appleRejectionTarget
  const legacyTarget = resolveLegacyPathRedirect(pathname)
  if (legacyTarget) return legacyTarget
  if (pathname === '/docs/cli/overview' || pathname === '/docs/cli/overview/') return '/docs/cli/'
  if (pathname === '/docs/getting-started' || pathname === '/docs/getting-started/') return '/docs/getting-started/quickstart/'
  if (pathname === '/docs/plugin/api' || pathname === '/docs/plugin/api/') return '/docs/plugins/updater/api/'
  if (pathname === '/docs/cli/cloud-build' || pathname.startsWith('/docs/cli/cloud-build/')) {
    return pathname.replace(/^\/docs\/cli\/cloud-build(?=\/|$)/, '/docs/builder')
  }
  return pathname
}

function withTrailingSlash(pathname: string): string {
  if (pathname === '/' || pathname.endsWith('/')) return pathname
  if (/\.[a-z0-9]{2,8}$/i.test(pathname) && !pathname.endsWith('.html')) return pathname
  return `${pathname}/`
}

function splitPathAndHash(value: string): { path: string; hash: string } {
  const hashIndex = value.indexOf('#')
  if (hashIndex === -1) return { path: value, hash: '' }
  return { path: value.slice(0, hashIndex), hash: value.slice(hashIndex) }
}

function canonicalInternalPathParts(pathname: string): { path: string; hash: string } {
  const { path, hash } = splitPathAndHash(rewriteRedirectPath(stripLocalePrefix(pathname)))
  return { path: withTrailingSlash(path), hash }
}

function shouldBypassTranslation(pathname: string): boolean {
  const originPath = stripLocalePrefix(pathname)
  if (STATIC_PREFIXES.some((prefix) => originPath === prefix || originPath.startsWith(prefix))) return true
  if (/\.[a-z0-9]{2,8}$/i.test(originPath) && !originPath.endsWith('.html')) return true
  return false
}

function hasUrlScheme(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)
}

function isHttpUrl(value: string): boolean {
  return /^https?:/i.test(value)
}

function pathnameHasLocalePrefix(pathname: string): boolean {
  const normalizedPathname = normalizePathname(pathname)
  return ALL_LOCALES.some((locale) => normalizedPathname === `/${locale}` || normalizedPathname.startsWith(`/${locale}/`))
}

function hasExplicitLocalePath(value: string, url: URL): boolean {
  if (!value.startsWith('/') && !value.startsWith('//') && !isHttpUrl(value)) return false
  return pathnameHasLocalePrefix(url.pathname)
}

function localizeHref(value: string, locale: Locale, requestUrl: URL): string {
  const trimmed = value.trim()
  if (!trimmed || trimmed.startsWith('#')) return value
  if (hasUrlScheme(trimmed) && !isHttpUrl(trimmed)) return value

  let url: URL
  try {
    url = new URL(trimmed, requestUrl)
  } catch {
    return value
  }

  if (url.host !== requestUrl.host) return value
  if (hasExplicitLocalePath(trimmed, url)) return value
  if (shouldBypassTranslation(url.pathname)) return value
  const { path: canonicalPath, hash: canonicalHash } = canonicalInternalPathParts(url.pathname)
  url.pathname = localizedPath(canonicalPath, locale)
  if (canonicalHash) url.hash = canonicalHash.startsWith('#') ? canonicalHash.slice(1) : canonicalHash
  if (trimmed.startsWith('//')) return `//${url.host}${url.pathname}${url.search}${url.hash}`
  if (isHttpUrl(trimmed)) return url.toString()
  return `${url.pathname}${url.search}${url.hash}`
}

function createOriginRequest(request: Request, originUrl: URL): Request {
  const headers = new Headers(request.headers)
  headers.set('Accept-Language', DEFAULT_LOCALE)
  headers.set('X-Capgo-Translation-Origin', 'english')
  headers.set('X-Capgo-Translation-Locale', extractLocale(new URL(request.url).pathname) || DEFAULT_LOCALE)
  headers.set(SKIP_AI_CRAWLER_TRACKING_HEADER, '1')
  // Shared translation cache: pin every origin fetch to one web version during a branch A/B test.
  headers.set('Cloudflare-Workers-Version-Key', 'translation-origin')
  headers.delete('If-None-Match')
  headers.delete('If-Modified-Since')

  return new Request(originUrl.toString(), {
    method: request.method,
    headers,
    redirect: 'manual',
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
  })
}

function isDocsOriginPath(pathname: string): boolean {
  return (
    pathname === '/docs' ||
    pathname.startsWith('/docs/') ||
    pathname.startsWith('/_docs/') ||
    pathname === '/llms.txt' ||
    pathname === '/llms-full.txt' ||
    pathname === '/llms-small.txt' ||
    pathname.startsWith('/_llms-txt/') ||
    pathname.startsWith('/sitemap-docs')
  )
}

async function fetchEnglishOrigin(request: Request, env: Env, requestUrl: URL): Promise<Response> {
  const originUrl = new URL(requestUrl)
  originUrl.pathname = stripLocalePrefix(originUrl.pathname)

  const service = isDocsOriginPath(originUrl.pathname) ? env.DOCS : env.WEB
  return await service.fetch(createOriginRequest(request, originUrl))
}

function isHtmlResponse(response: Response): boolean {
  return response.headers.get('Content-Type')?.toLowerCase().includes('text/html') ?? false
}

function isRedirect(response: Response): boolean {
  return response.status >= 300 && response.status < 400 && response.headers.has('Location')
}

function isStableTerminalResponse(response: Response): boolean {
  return isRedirect(response) || response.ok
}

function localizeRedirect(response: Response, requestUrl: URL, locale: Locale): Response {
  const headers = new Headers(response.headers)
  const location = headers.get('Location')
  if (!location) return response

  const locationUrl = new URL(location, requestUrl)
  if (locationUrl.origin === requestUrl.origin) {
    locationUrl.pathname = localizedPath(locationUrl.pathname, locale)
    headers.set('Location', `${locationUrl.pathname}${locationUrl.search}${locationUrl.hash}`)
  }

  return new Response(null, { status: response.status, statusText: response.statusText, headers })
}

function readTranslatedAt(response: Response): number {
  const value = response.headers.get('X-Capgo-Translated-At')
  if (!value) return 0
  const timestamp = Number.parseInt(value, 10)
  return Number.isFinite(timestamp) ? timestamp : 0
}

function readTranslationSourceHash(response: Response): string | null {
  const value = response.headers.get(TRANSLATION_SOURCE_HASH_HEADER)
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null
}

function isTranslatedResponseFreshForJob(response: Response, job: TranslationJob): boolean {
  if (Date.now() - readTranslatedAt(response) > FRESH_MS) return false
  return !job.sourceHash || readTranslationSourceHash(response) === job.sourceHash
}

function applyNormalizedTranslationSearch(targetUrl: URL, requestUrl: URL): void {
  targetUrl.search = ''
  const params = normalizedTranslationSearchParams(requestUrl)
  params.forEach((value, name) => {
    targetUrl.searchParams.append(name, value)
  })
}

function cacheKeyFor(requestUrl: URL, locale: Locale): Request {
  const cacheUrl = new URL(requestUrl)
  cacheUrl.pathname = localizedPath(cacheUrl.pathname, locale)
  applyNormalizedTranslationSearch(cacheUrl, requestUrl)
  cacheUrl.searchParams.set('__capgo_translation_cache', TRANSLATION_CACHE_VERSION)
  return new Request(cacheUrl.toString(), { method: 'GET' })
}

function englishSourceHtmlKeyFor(requestUrl: URL): Request {
  const cacheUrl = new URL(requestUrl)
  cacheUrl.pathname = withTrailingSlash(stripLocalePrefix(cacheUrl.pathname))
  applyNormalizedTranslationSearch(cacheUrl, requestUrl)
  cacheUrl.searchParams.set('__capgo_translation_english_source', TRANSLATION_CACHE_VERSION)
  return new Request(cacheUrl.toString(), { method: 'GET' })
}

function pendingKeyFor(requestUrl: URL, locale: Locale): Request {
  const pendingUrl = new URL(requestUrl)
  pendingUrl.pathname = localizedPath(pendingUrl.pathname, locale)
  applyNormalizedTranslationSearch(pendingUrl, requestUrl)
  pendingUrl.searchParams.set('__capgo_translation_pending', TRANSLATION_CACHE_VERSION)
  return new Request(pendingUrl.toString(), { method: 'GET' })
}

function defaultCache(): Cache | null {
  return typeof caches !== 'undefined' && caches?.default ? caches.default : null
}

function pageR2MissKeyFor(requestUrl: URL, locale: Locale): Request {
  const missUrl = new URL(requestUrl)
  missUrl.pathname = localizedPath(missUrl.pathname, locale)
  applyNormalizedTranslationSearch(missUrl, requestUrl)
  missUrl.searchParams.set('__capgo_translation_r2_miss', TRANSLATION_CACHE_VERSION)
  return new Request(missUrl.toString(), { method: 'GET' })
}

function memoryCacheKey(storeKey: string): Request {
  return new Request(`https://translation-memory.capgo.internal/${storeKey}`, { method: 'GET' })
}

function sourceCheckKeyFor(requestUrl: URL, locale: Locale): Request {
  const checkUrl = new URL(requestUrl)
  checkUrl.pathname = localizedPath(checkUrl.pathname, locale)
  applyNormalizedTranslationSearch(checkUrl, requestUrl)
  checkUrl.searchParams.set('__capgo_translation_source_check', TRANSLATION_CACHE_VERSION)
  return new Request(checkUrl.toString(), { method: 'GET' })
}

function requestCfMetadata(request: Request): { verifiedBotCategory?: string } | undefined {
  return (request as Request & { cf?: { verifiedBotCategory?: string } }).cf
}

function isCrawlerRequest(request: Request): boolean {
  if (requestCfMetadata(request)?.verifiedBotCategory) return true

  const userAgent = request.headers.get('user-agent') || ''
  return /\b(?:bot|crawler|spider|crawl|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|linkedinbot|pinterest|petalbot|ahrefsbot|semrushbot|bytespider|gptbot|claudebot|perplexitybot)\b/i.test(
    userAgent,
  )
}

function shouldUsePriorityTranslationQueue(request: Request): boolean {
  return !isCrawlerRequest(request)
}

async function putTranslationPendingMarker(requestUrl: URL, locale: Locale, reason: TranslationQueueReason, priority: boolean, sourceHash?: string): Promise<void> {
  const headers = new Headers({
    'Cache-Control': `public, max-age=${TRANSLATION_PENDING_SECONDS}`,
    'X-Capgo-Translation-Pending': reason,
    'X-Capgo-Translation-Priority': priority ? '1' : '0',
  })
  if (sourceHash) headers.set(TRANSLATION_SOURCE_HASH_HEADER, sourceHash)

  await caches.default.put(pendingKeyFor(requestUrl, locale), new Response(reason, { headers }))
}

async function putTranslationPendingMarkerSafely(requestUrl: URL, locale: Locale, reason: TranslationQueueReason, priority: boolean, sourceHash?: string): Promise<void> {
  try {
    await putTranslationPendingMarker(requestUrl, locale, reason, priority, sourceHash)
  } catch (error) {
    console.error('Failed to refresh translated page pending marker', { pathname: requestUrl.pathname, locale, reason, error: errorMessage(error) })
  }
}

function canonicalTranslationStoreUrl(requestUrl: URL, locale: Locale): string {
  const storeUrl = new URL(requestUrl)
  storeUrl.pathname = localizedPath(storeUrl.pathname, locale)
  applyNormalizedTranslationSearch(storeUrl, requestUrl)
  storeUrl.hash = ''
  return storeUrl.toString()
}

async function translationStoreKey(kind: 'pages' | 'state', requestUrl: URL, locale: Locale): Promise<string> {
  if (kind === 'pages') return storedTranslationPageKey(canonicalTranslationStoreUrl(requestUrl, locale), locale)
  const urlHash = await sha256Hex(canonicalTranslationStoreUrl(requestUrl, locale))
  return `${kind}/${TRANSLATION_CACHE_VERSION}/${locale}/${urlHash}.json`
}

function isSpeedBrainRulesPath(pathname: string): boolean {
  return extractLocale(pathname) !== null && stripLocalePrefix(pathname) === SPEED_BRAIN_RULES_PATH
}

function speedBrainRulesHeaderValue(locale: Locale): string {
  return `"/${locale}${SPEED_BRAIN_RULES_PATH}"`
}

function speedBrainRulesResponse(isHead: boolean): Response {
  return new Response(isHead ? null : '{}', {
    status: 200,
    headers: {
      'Content-Type': 'application/speculationrules+json; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

function applySpeedBrainOptOut(headers: Headers, locale: Locale | null): void {
  if (locale && headers.get('Content-Type')?.toLowerCase().includes('text/html')) {
    headers.set('Speculation-Rules', speedBrainRulesHeaderValue(locale))
    return
  }
  headers.delete('Speculation-Rules')
}

function withResponseHeaders(response: Response, cacheState: 'MISS' | 'HIT' | 'STALE' | 'BYPASS', locale: Locale | null, isHead = false): Response {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', CLIENT_NO_STORE)
  headers.set('CDN-Cache-Control', CLIENT_NO_STORE)
  headers.set('Cloudflare-CDN-Cache-Control', CLIENT_NO_STORE)
  headers.set('Pragma', 'no-cache')
  headers.set('Expires', '0')
  headers.set('X-Capgo-Translation-Cache', cacheState)
  headers.delete('ETag')
  headers.delete('Last-Modified')
  headers.delete('Content-Length')
  applySpeedBrainOptOut(headers, locale)
  return new Response(isHead ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

function temporaryEnglishRedirectResponse(requestUrl: URL, isHead = false): Response {
  const headers = new Headers({
    Location: localizedPath(requestUrl.pathname, DEFAULT_LOCALE) + requestUrl.search,
    'X-Capgo-Translation-Fallback': 'temporary-english-redirect',
  })
  return withResponseHeaders(new Response(null, { status: 302, headers }), 'BYPASS', extractLocale(requestUrl.pathname), isHead)
}

async function temporaryEnglishCrawlerResponse(request: Request, env: Env, requestUrl: URL, locale: Locale, isHead = false): Promise<Response> {
  const originResponse = await fetchEnglishOrigin(request, env, requestUrl)
  if (isRedirect(originResponse)) {
    return withResponseHeaders(localizeRedirect(originResponse, requestUrl, locale), 'BYPASS', locale, isHead)
  }
  if (isHtmlResponse(originResponse) && (originResponse.status === 404 || originResponse.status === 410)) {
    const sourceHtml = await originResponse.text()
    const localizedHtml = rewriteMetadataForEnglishCanonical(sourceHtml, requestUrl)
    const headers = new Headers(originResponse.headers)
    headers.set('Content-Type', 'text/html; charset=utf-8')
    headers.set('X-Capgo-Translation-Fallback', 'temporary-english-canonical')
    headers.delete('Content-Length')
    return withResponseHeaders(
      new Response(isHead ? null : localizedHtml, {
        status: originResponse.status,
        statusText: originResponse.statusText,
        headers,
      }),
      'BYPASS',
      locale,
      isHead,
    )
  }
  if (!originResponse.ok || !isHtmlResponse(originResponse)) return withResponseHeaders(originResponse, 'BYPASS', locale, isHead)

  const sourceHtml = await originResponse.text()
  const localizedHtml = rewriteMetadataForEnglishCanonical(sourceHtml, requestUrl)
  const headers = new Headers(originResponse.headers)
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set('X-Capgo-Translation-Fallback', 'temporary-english-canonical')
  headers.delete('Content-Length')
  headers.delete('Refresh')
  headers.delete('Retry-After')
  return withResponseHeaders(
    new Response(isHead ? null : localizedHtml, {
      status: 200,
      statusText: 'OK',
      headers,
    }),
    'MISS',
    locale,
    isHead,
  )
}

function toCachedResponse(response: Response, sourceHash?: string): Response {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', `public, max-age=${CACHE_KEEP_SECONDS}`)
  headers.set('X-Capgo-Translated-At', Date.now().toString())
  if (sourceHash) headers.set(TRANSLATION_SOURCE_HASH_HEADER, sourceHash)
  headers.delete('Content-Length')
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

function splitLongCoreText(value: string): string[] {
  const chunks: string[] = []
  let cursor = 0

  while (cursor < value.length) {
    let end = Math.min(cursor + MAX_BATCH_CHARS, value.length)
    if (end < value.length) {
      let splitIndex = end - 1
      const minimumSplitIndex = cursor + Math.floor(MAX_BATCH_CHARS * 0.6)
      while (splitIndex > minimumSplitIndex && !isWhitespace(value[splitIndex])) splitIndex -= 1
      if (splitIndex > cursor) end = splitIndex + 1
    }

    chunks.push(value.slice(cursor, end))
    cursor = end
  }

  return chunks
}

function normalizeNavAnchorPath(href: string): string | null {
  const trimmed = href.trim()
  if (!trimmed || trimmed.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null

  let pathOnly = trimmed
  if (trimmed.startsWith('//')) {
    try {
      pathOnly = new URL(`https:${trimmed}`).pathname
    } catch {
      return null
    }
  } else if (trimmed.startsWith('/')) {
    pathOnly = trimmed.split(/[?#]/)[0] ?? trimmed
  } else {
    return null
  }

  const withoutLocale = pathOnly.replace(/^\/(?:de|es|fr|id|it|ja|ko|zh)(?=\/)/, '') || '/'
  const normalized = withoutLocale.endsWith('/') ? withoutLocale : `${withoutLocale}/`
  return (NAV_GUARD_PATHS as readonly string[]).includes(normalized) ? normalized : null
}

function isNavGuardSegment(segment: Segment): boolean {
  if (!segment.anchorPath) return false
  const expected = NAV_PATH_EXPECTED_SOURCES[segment.anchorPath as (typeof NAV_GUARD_PATHS)[number]]
  return Boolean(expected?.has(segment.text))
}

function addSegment(parts: HtmlPart[], segments: Segment[], text: string, mode: Segment['mode'], inBody: boolean, quote?: string, anchorPath?: string): void {
  if (!hasAsciiLetter(text)) {
    parts.push(text)
    return
  }

  const { start, end } = textCoreBounds(text)
  const leading = text.slice(0, start)
  const trailing = text.slice(end)
  const core = text.slice(start, end)
  if (!core || !hasAsciiLetter(core)) {
    parts.push(text)
    return
  }

  const chunks = splitLongCoreText(core)
  for (let index = 0; index < chunks.length; index += 1) {
    const segmentIndex =
      segments.push({
        text: chunks[index],
        leading: index === 0 ? leading : '',
        trailing: index === chunks.length - 1 ? trailing : '',
        mode,
        inBody,
        quote,
        anchorPath,
      }) - 1
    parts.push({ segmentIndex })
  }
}

function tagNameOf(tag: string): string | null {
  if (!tag.startsWith('<')) return null
  let index = tag.startsWith('</') ? 2 : 1
  while (index < tag.length && isWhitespace(tag[index])) index += 1

  const start = index
  while (index < tag.length && isNameChar(tag[index])) index += 1
  if (index === start) return null

  return tag.slice(start, index).toLowerCase()
}

function isClosingTag(tag: string): boolean {
  return tag.startsWith('</')
}

function isSelfClosingTag(tag: string, tagName: string): boolean {
  return tag.endsWith('/>') || VOID_TAGS.has(tagName)
}

function collectQuotedAttributes(tag: string): AttributeMatch[] {
  const attributes: AttributeMatch[] = []
  let index = 0

  while (index < tag.length) {
    const equalsIndex = tag.indexOf('=', index)
    if (equalsIndex === -1) break

    let nameEnd = equalsIndex
    while (nameEnd > index && isWhitespace(tag[nameEnd - 1])) nameEnd -= 1

    let nameStart = nameEnd
    while (nameStart > 0 && isNameChar(tag[nameStart - 1])) nameStart -= 1

    let quoteIndex = equalsIndex + 1
    while (quoteIndex < tag.length && isWhitespace(tag[quoteIndex])) quoteIndex += 1

    const quote = tag[quoteIndex]
    if (nameStart === nameEnd) {
      index = equalsIndex + 1
      continue
    }

    const attributeName = tag.slice(nameStart, nameEnd)

    if (quote === '"' || quote === "'") {
      const valueStart = quoteIndex + 1
      const valueEnd = tag.indexOf(quote, valueStart)
      if (valueEnd === -1) break

      attributes.push({
        name: attributeName,
        quote,
        value: tag.slice(valueStart, valueEnd),
        start: nameStart,
        valueStart,
        valueEnd,
        end: valueEnd + 1,
      })
      index = valueEnd + 1
      continue
    }

    const valueStart = quoteIndex
    let valueEnd = valueStart
    while (valueEnd < tag.length) {
      const char = tag[valueEnd]
      if (isWhitespace(char) || char === '>') break
      if (char === '/' && tag[valueEnd + 1] === '>') break
      valueEnd += 1
    }
    if (valueEnd === valueStart) {
      index = equalsIndex + 1
      continue
    }

    attributes.push({
      name: attributeName,
      quote: '',
      value: tag.slice(valueStart, valueEnd),
      start: nameStart,
      valueStart,
      valueEnd,
      end: valueEnd,
    })
    index = valueEnd
  }

  return attributes
}

function readAttributeValue(tag: string, attrName: string): string | null {
  const normalizedAttr = attrName.toLowerCase()
  const attribute = collectQuotedAttributes(tag).find((item) => item.name.toLowerCase() === normalizedAttr)
  return attribute?.value ?? null
}

function isSupportedLanguagePath(value: string): boolean {
  return (ALL_LOCALES as readonly string[]).includes(value)
}

function languageSelectorTargetLocale(tag: string): string | null {
  const dataLanguage = readAttributeValue(tag, 'data-language')
  if (dataLanguage && isSupportedLanguagePath(dataLanguage)) return dataLanguage

  const id = readAttributeValue(tag, 'id')
  if (!id?.startsWith('language_')) return null

  const idLocale = id.slice('language_'.length)
  return isSupportedLanguagePath(idLocale) ? idLocale : null
}

function hasNoTranslateClass(className: string | null): boolean {
  if (!className) return false
  return className
    .split(/\s+/)
    .filter(Boolean)
    .some((item) => item.toLowerCase() === 'notranslate')
}

function shouldSkipElementText(tag: string, tagName: string): boolean {
  if (SKIP_TEXT_TAGS.has(tagName)) return true

  const translate = readAttributeValue(tag, 'translate')
  if (translate?.trim().toLowerCase() === 'no') return true
  if (hasNoTranslateClass(readAttributeValue(tag, 'class'))) return true

  const id = readAttributeValue(tag, 'id')
  if (id && (LANGUAGE_SELECTOR_SKIP_IDS.has(id) || id.startsWith('language_'))) return true

  return languageSelectorTargetLocale(tag) !== null
}

function getMetaKey(tag: string): string | null {
  return readAttributeValue(tag, 'name')?.toLowerCase() ?? readAttributeValue(tag, 'property')?.toLowerCase() ?? null
}

function shouldTranslateAttribute(tag: string, tagName: string, attrName: string, attrValue: string): boolean {
  const normalizedAttr = attrName.toLowerCase()
  const trimmed = attrValue.trim()
  if (!trimmed || !hasAsciiLetter(trimmed)) return false
  const lowerTrimmed = trimmed.toLowerCase()
  if (lowerTrimmed.startsWith('http:') || lowerTrimmed.startsWith('https:') || lowerTrimmed.startsWith('mailto:') || lowerTrimmed.startsWith('tel:')) return false
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('{') || trimmed.startsWith('[')) return false

  if (tagName === 'meta' && normalizedAttr === 'content') {
    const metaKey = getMetaKey(tag)
    return Boolean(metaKey && TRANSLATABLE_META.has(metaKey))
  }

  return TRANSLATABLE_ATTRIBUTES.has(normalizedAttr)
}

function appendTag(parts: HtmlPart[], segments: Segment[], tag: string, skipText: boolean, inBody: boolean, anchorPath?: string): void {
  const tagName = tagNameOf(tag)
  if (!tagName || skipText || isClosingTag(tag)) {
    parts.push(tag)
    return
  }

  let lastIndex = 0
  let matched = false

  for (const attribute of collectQuotedAttributes(tag)) {
    if (!shouldTranslateAttribute(tag, tagName, attribute.name, attribute.value)) continue

    const outputQuote = attribute.quote || '"'
    parts.push(tag.slice(lastIndex, attribute.start), tag.slice(attribute.start, attribute.valueStart))
    if (!attribute.quote) parts.push(outputQuote)
    addSegment(parts, segments, attribute.value, 'attribute', inBody, outputQuote, anchorPath)
    parts.push(outputQuote)
    lastIndex = attribute.end
    matched = true
  }

  if (!matched) {
    parts.push(tag)
    return
  }

  parts.push(tag.slice(lastIndex))
}

function findTagEnd(html: string, tagStartIndex: number): number | null {
  let quote: '"' | "'" | null = null

  for (let index = tagStartIndex + 1; index < html.length; index += 1) {
    const char = html[index]

    if (quote) {
      if (char === quote) quote = null
      continue
    }

    if (char === '"' || char === "'") {
      quote = char
      continue
    }

    if (char === '>') return index
  }

  return null
}

function findNextHtmlTag(html: string, startIndex: number): { index: number; end: number; tag: string } | null {
  const index = html.indexOf('<', startIndex)
  if (index === -1) return null

  if (html.startsWith('<!--', index)) {
    const commentEnd = html.indexOf('-->', index + 4)
    const end = commentEnd === -1 ? html.length : commentEnd + 3
    return { index, end, tag: html.slice(index, end) }
  }

  if (html.startsWith('<![CDATA[', index)) {
    const cdataEnd = html.indexOf(']]>', index + 9)
    const end = cdataEnd === -1 ? html.length : cdataEnd + 3
    return { index, end, tag: html.slice(index, end) }
  }

  const tagEnd = findTagEnd(html, index)
  if (tagEnd === null) return null
  const end = tagEnd + 1
  return { index, end, tag: html.slice(index, end) }
}

function findNamedTag(html: string, startIndex: number, needle: string): { index: number; end: number; tag: string } | null {
  const lowerHtml = html.toLowerCase()
  const lowerNeedle = needle.toLowerCase()
  let searchIndex = startIndex

  while (searchIndex < html.length) {
    const index = lowerHtml.indexOf(lowerNeedle, searchIndex)
    if (index === -1) return null

    const boundary = html[index + lowerNeedle.length] ?? ''
    if (!isTagNameBoundary(boundary)) {
      searchIndex = index + lowerNeedle.length
      continue
    }

    const tagEnd = findTagEnd(html, index)
    if (tagEnd === null) return null

    const end = tagEnd + 1
    return { index, end, tag: html.slice(index, end) }
  }

  return null
}

function findClosingTag(html: string, startIndex: number, tagName: string): { index: number; end: number; tag: string } | null {
  if (RAW_TEXT_SKIP_TAGS.has(tagName)) return findNamedTag(html, startIndex, `</${tagName}`)

  let depth = 1
  let cursor = startIndex

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) return null

    const nextTagName = tagNameOf(nextTag.tag)
    if (nextTagName === tagName) {
      if (isClosingTag(nextTag.tag)) {
        depth -= 1
        if (depth === 0) return nextTag
      } else if (!isSelfClosingTag(nextTag.tag, tagName)) {
        depth += 1
      }
    }

    cursor = nextTag.end
  }

  return null
}

type HtmlScript = {
  start: number
  end: number
  outerHtml: string
  id: string | null
  src: string | null
  type: string
  executable: boolean
  workerOwned: boolean
  external: boolean
}

type ScriptInsertionMode = 'after' | 'before' | 'body'
type ScriptInsertionGroup = { marker?: string; mode: ScriptInsertionMode; html: string[] }

function normalizeScriptType(type: string | null): string {
  return (type ?? '').trim().toLowerCase()
}

function isExecutableScriptType(type: string): boolean {
  return EXECUTABLE_SCRIPT_TYPES.has(type)
}

function collectHtmlScripts(html: string): HtmlScript[] {
  const scripts: HtmlScript[] = []
  let cursor = 0

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    if (tagNameOf(nextTag.tag) !== 'script' || isClosingTag(nextTag.tag)) {
      cursor = nextTag.end
      continue
    }

    const type = normalizeScriptType(readAttributeValue(nextTag.tag, 'type'))
    const id = readAttributeValue(nextTag.tag, 'id')
    const src = readAttributeValue(nextTag.tag, 'src')
    let end = nextTag.end

    if (!isSelfClosingTag(nextTag.tag, 'script')) {
      const closing = findClosingTag(html, nextTag.end, 'script')
      if (!closing) {
        cursor = nextTag.end
        continue
      }
      end = closing.end
    }

    scripts.push({
      start: nextTag.index,
      end,
      outerHtml: html.slice(nextTag.index, end),
      id,
      src,
      type,
      executable: isExecutableScriptType(type),
      workerOwned: Boolean(id && WORKER_OWNED_SCRIPT_IDS.has(id)),
      external: Boolean(src),
    })
    cursor = end
  }

  return scripts
}

function syncableScripts(html: string): HtmlScript[] {
  return collectHtmlScripts(html).filter((script) => script.executable && !script.workerOwned)
}

function normalizeScriptSrc(src: string): string {
  try {
    const url = new URL(src, 'https://capgo.app')
    const pathname = url.pathname.replace(/\/([^/]+)\.[a-z0-9_-]{6,}\.((?:m)?js)$/i, '/$1.$2')
    return `${url.origin}${pathname}`
  } catch {
    return src
  }
}

function scriptIdentityKey(script: HtmlScript): string | null {
  if (script.id) return `id:${script.id}`
  if (script.src) return `src:${normalizeScriptSrc(script.src)}`
  return null
}

function applyHtmlRangeReplacements(html: string, replacements: Array<{ start: number; end: number; value: string }>): string {
  const ordered = [...replacements].sort((left, right) => right.start - left.start)
  let rewritten = html
  for (const replacement of ordered) {
    rewritten = `${rewritten.slice(0, replacement.start)}${replacement.value}${rewritten.slice(replacement.end)}`
  }
  return rewritten
}

function findPairedScriptAnchor(englishScripts: HtmlScript[], englishIndex: number, paired: (script: HtmlScript) => boolean): { marker: string; mode: 'after' | 'before' } | null {
  for (let index = englishIndex - 1; index >= 0; index -= 1) {
    if (paired(englishScripts[index])) return { marker: englishScripts[index].outerHtml, mode: 'after' }
  }
  for (let index = englishIndex + 1; index < englishScripts.length; index += 1) {
    if (paired(englishScripts[index])) return { marker: englishScripts[index].outerHtml, mode: 'before' }
  }
  return null
}

function unusedScriptIndexes(scripts: HtmlScript[], used: Set<number>, include: (script: HtmlScript) => boolean): number[] {
  const indexes: number[] = []
  for (const [index, script] of scripts.entries()) {
    if (!used.has(index) && include(script)) indexes.push(index)
  }
  return indexes
}

function groupScriptIndexesByType(scripts: HtmlScript[], indexes: number[]): Map<string, number[]> {
  const groups = new Map<string, number[]>()
  for (const index of indexes) {
    const type = scripts[index].type
    const list = groups.get(type)
    if (list) list.push(index)
    else groups.set(type, [index])
  }
  return groups
}

function executableScriptBody(script: HtmlScript): string {
  return script.outerHtml.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>\s*$/i, '')
}

function scriptTokenOverlap(left: HtmlScript, right: HtmlScript): number {
  const leftTokens = new Set(executableScriptBody(left).match(/[A-Za-z_$][\w$]{3,}/g) ?? [])
  const rightTokens = new Set(executableScriptBody(right).match(/[A-Za-z_$][\w$]{3,}/g) ?? [])
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0
  let shared = 0
  for (const token of leftTokens) {
    if (rightTokens.has(token)) shared += 1
  }
  return shared / Math.min(leftTokens.size, rightTokens.size)
}

function pairInlineScriptsByIndex(translatedGroup: number[], englishGroup: number[], takePair: (translatedIndex: number, englishIndex: number) => void): void {
  for (let index = 0; index < englishGroup.length; index += 1) {
    takePair(translatedGroup[index], englishGroup[index])
  }
}

function findBestOverlappingInlineIndex(translatedScripts: HtmlScript[], englishScript: HtmlScript, translatedGroup: number[], usedTranslated: Set<number>): number | undefined {
  let bestIndex: number | undefined
  let bestScore = 0.3
  for (const translatedIndex of translatedGroup) {
    if (usedTranslated.has(translatedIndex)) continue
    const score = scriptTokenOverlap(translatedScripts[translatedIndex], englishScript)
    if (score <= bestScore) continue
    bestScore = score
    bestIndex = translatedIndex
  }
  return bestIndex
}

function pairInlineScriptsByOverlap(
  translatedScripts: HtmlScript[],
  englishScripts: HtmlScript[],
  translatedGroup: number[],
  englishGroup: number[],
  takePair: (translatedIndex: number, englishIndex: number) => void,
): void {
  const usedTranslated = new Set<number>()
  for (const englishIndex of englishGroup) {
    const bestIndex = findBestOverlappingInlineIndex(translatedScripts, englishScripts[englishIndex], translatedGroup, usedTranslated)
    if (bestIndex === undefined) continue
    usedTranslated.add(bestIndex)
    takePair(bestIndex, englishIndex)
  }
}

function pairRemainingInlineScripts(
  translatedScripts: HtmlScript[],
  englishScripts: HtmlScript[],
  translatedUsed: Set<number>,
  englishUsed: Set<number>,
  takePair: (translatedIndex: number, englishIndex: number) => void,
): void {
  const remainingTranslated = unusedScriptIndexes(translatedScripts, translatedUsed, (script) => !script.external)
  const remainingEnglish = unusedScriptIndexes(englishScripts, englishUsed, (script) => !script.external)
  const translatedByType = groupScriptIndexesByType(translatedScripts, remainingTranslated)
  const englishByType = groupScriptIndexesByType(englishScripts, remainingEnglish)

  for (const [type, englishGroup] of englishByType) {
    const translatedGroup = translatedByType.get(type) ?? []
    if (translatedGroup.length === englishGroup.length) {
      pairInlineScriptsByIndex(translatedGroup, englishGroup, takePair)
      continue
    }
    pairInlineScriptsByOverlap(translatedScripts, englishScripts, translatedGroup, englishGroup, takePair)
  }
}

function groupExtraEnglishScripts(extras: HtmlScript[], englishScripts: HtmlScript[], pairedEnglish: Set<HtmlScript>): ScriptInsertionGroup[] {
  const paired = (script: HtmlScript): boolean => pairedEnglish.has(script)
  const groups = new Map<string, ScriptInsertionGroup>()

  for (const extra of extras) {
    const anchor = findPairedScriptAnchor(englishScripts, englishScripts.indexOf(extra), paired)
    const key = anchor ? `${anchor.mode}:${anchor.marker}` : 'body'
    const existing = groups.get(key)
    if (existing) {
      existing.html.push(extra.outerHtml)
      continue
    }
    groups.set(key, anchor ? { ...anchor, html: [extra.outerHtml] } : { mode: 'body', html: [extra.outerHtml] })
  }

  return [...groups.values()]
}

function applyAnchoredScriptInsertions(html: string, groups: ScriptInsertionGroup[]): string {
  let rewritten = html
  const placements: Array<{ index: number; value: string }> = []

  for (const group of groups) {
    const value = group.html.join('\n')
    const found = group.marker ? rewritten.indexOf(group.marker) : -1
    if (!group.marker || found === -1) {
      rewritten = insertBeforeClosingTag(rewritten, 'body', value)
      continue
    }
    placements.push({
      index: group.mode === 'after' ? found + group.marker.length : found,
      value,
    })
  }

  placements.sort((left, right) => right.index - left.index)
  for (const placement of placements) {
    rewritten = `${rewritten.slice(0, placement.index)}\n${placement.value}${rewritten.slice(placement.index)}`
  }
  return rewritten
}

function insertSyncedEnglishScripts(html: string, extras: HtmlScript[], englishScripts: HtmlScript[], pairedEnglish: Set<HtmlScript>): string {
  if (extras.length === 0) return html
  return applyAnchoredScriptInsertions(html, groupExtraEnglishScripts(extras, englishScripts, pairedEnglish))
}

function readDocumentTitle(html: string): string | null {
  const opening = findNamedTag(html, 0, '<title')
  if (!opening) return null
  const closing = findClosingTag(html, opening.end, 'title')
  if (!closing) return null
  const title = html.slice(opening.end, closing.index).trim()
  return title.length > 0 ? title : null
}

type TranslatableMetaField = {
  keyName: 'name' | 'property'
  keyValue: string
  metaKey: string
}

function collectTranslatableMetaFields(html: string): TranslatableMetaField[] {
  const fields: TranslatableMetaField[] = []
  const seenMetaKeys = new Set<string>()
  let cursor = 0

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    if (tagNameOf(nextTag.tag) === 'meta') {
      const metaKey = getMetaKey(nextTag.tag)
      const content = readAttributeValue(nextTag.tag, 'content')
      if (metaKey && content && TRANSLATABLE_META.has(metaKey) && !seenMetaKeys.has(metaKey)) {
        const keyName = readAttributeValue(nextTag.tag, 'name') ? 'name' : 'property'
        const keyValue = readAttributeValue(nextTag.tag, keyName) ?? metaKey
        seenMetaKeys.add(metaKey)
        fields.push({ keyName, keyValue, metaKey })
      }
    }

    cursor = nextTag.end
  }

  return fields
}

function syncExecutableScriptsFromEnglish(translatedHtml: string, englishHtml: string): string {
  const translatedScripts = syncableScripts(translatedHtml)
  const englishScripts = syncableScripts(englishHtml)
  const translatedUsed = new Set<number>()
  const englishUsed = new Set<number>()
  const pairs: Array<{ translated: HtmlScript; english: HtmlScript }> = []

  const takePair = (translatedIndex: number, englishIndex: number): void => {
    if (translatedUsed.has(translatedIndex) || englishUsed.has(englishIndex)) return
    translatedUsed.add(translatedIndex)
    englishUsed.add(englishIndex)
    pairs.push({ translated: translatedScripts[translatedIndex], english: englishScripts[englishIndex] })
  }

  const translatedByKey = new Map<string, number[]>()
  for (const [index, script] of translatedScripts.entries()) {
    const key = scriptIdentityKey(script)
    if (!key) continue
    const list = translatedByKey.get(key)
    if (list) list.push(index)
    else translatedByKey.set(key, [index])
  }

  for (const [englishIndex, script] of englishScripts.entries()) {
    const key = scriptIdentityKey(script)
    if (!key) continue
    const translatedIndex = translatedByKey.get(key)?.find((index) => !translatedUsed.has(index))
    if (translatedIndex === undefined) continue
    takePair(translatedIndex, englishIndex)
  }

  pairRemainingInlineScripts(translatedScripts, englishScripts, translatedUsed, englishUsed, takePair)

  const replacements = pairs
    .filter((pair) => pair.translated.outerHtml !== pair.english.outerHtml)
    .map((pair) => ({ start: pair.translated.start, end: pair.translated.end, value: pair.english.outerHtml }))
  const rewritten = applyHtmlRangeReplacements(translatedHtml, replacements)
  const extras = englishScripts.filter((_, index) => !englishUsed.has(index))
  return insertSyncedEnglishScripts(rewritten, extras, englishScripts, new Set(pairs.map((pair) => pair.english)))
}

function collectSegments(html: string): { parts: HtmlPart[]; segments: Segment[] } {
  const parts: HtmlPart[] = []
  const segments: Segment[] = []
  const skipStack: string[] = []
  const anchorStack: string[] = []
  let insideBody = false
  let lastIndex = 0

  const currentAnchorPath = (): string | undefined => anchorStack[anchorStack.length - 1]

  while (lastIndex < html.length) {
    const skippedTagName = skipStack[skipStack.length - 1]
    if (skippedTagName) {
      const closingTag = findClosingTag(html, lastIndex, skippedTagName)
      if (!closingTag) {
        parts.push(html.slice(lastIndex))
        lastIndex = html.length
        break
      }

      parts.push(html.slice(lastIndex, closingTag.index), closingTag.tag)
      skipStack.pop()
      lastIndex = closingTag.end
      continue
    }

    const nextTag = findNextHtmlTag(html, lastIndex)
    if (!nextTag) break

    const { tag } = nextTag
    const text = html.slice(lastIndex, nextTag.index)

    if (text) {
      addSegment(parts, segments, text, 'text', insideBody, undefined, currentAnchorPath())
    }

    const tagName = tagNameOf(tag)
    const skipElement = Boolean(tagName && !isClosingTag(tag) && shouldSkipElementText(tag, tagName))

    if (tagName === 'a' && !isClosingTag(tag) && !skipElement) {
      const href = readAttributeValue(tag, 'href')
      const normalized = href ? normalizeNavAnchorPath(href) : null
      if (normalized) anchorStack.push(normalized)
    }

    if (skipElement) {
      parts.push(tag)
    } else {
      appendTag(parts, segments, tag, false, insideBody, currentAnchorPath())
    }

    if (tagName === 'a' && isClosingTag(tag)) {
      if (anchorStack.length > 0) anchorStack.pop()
    }

    if (tagName === 'body' && isClosingTag(tag)) {
      insideBody = false
    }

    if (tagName && !isClosingTag(tag) && !isSelfClosingTag(tag, tagName) && skipElement) {
      skipStack.push(tagName)
    }

    if (tagName === 'body' && !isClosingTag(tag) && !isSelfClosingTag(tag, tagName)) {
      insideBody = true
    }

    lastIndex = nextTag.end
  }

  const tail = html.slice(lastIndex)
  if (tail) {
    if (skipStack.length > 0) parts.push(tail)
    else addSegment(parts, segments, tail, 'text', insideBody, undefined, currentAnchorPath())
  }

  const known = new Set(segments.map((segment) => normalizeStructuredDataLabel(decodeHtmlEntities(segment.text))))
  for (const text of collectStructuredDataTexts(html)) {
    if (!known.has(text) && hasAsciiLetter(text)) {
      known.add(text)
      segments.push({ text, leading: '', trailing: '', mode: 'text', inBody: false })
    }
  }

  return { parts, segments }
}

function buildBatches(segments: Segment[]): string[][] {
  const batches: string[][] = []
  let currentBatch: string[] = []
  let currentLength = 0

  const flushCurrentBatch = (): void => {
    if (currentBatch.length === 0) return
    batches.push(currentBatch)
    currentBatch = []
    currentLength = 0
  }

  for (const segment of segments) {
    if (isNavGuardSegment(segment)) {
      flushCurrentBatch()
      batches.push([segment.text])
      continue
    }

    const nextLength = currentLength + segment.text.length
    if (currentBatch.length > 0 && (nextLength > MAX_AI_BATCH_CHARS || currentBatch.length >= MAX_BATCH_ITEMS)) {
      flushCurrentBatch()
    }
    currentBatch.push(segment.text)
    currentLength += segment.text.length
  }

  flushCurrentBatch()
  return batches
}

function dedupeBatchForTranslation(batch: string[]): { uniqueBatch: string[]; expandIndexes: number[] } {
  const uniqueBatch: string[] = []
  const sourceToUniqueIndex = new Map<string, number>()
  const expandIndexes: number[] = []

  for (const text of batch) {
    let uniqueIndex = sourceToUniqueIndex.get(text)
    if (uniqueIndex === undefined) {
      uniqueIndex = uniqueBatch.length
      sourceToUniqueIndex.set(text, uniqueIndex)
      uniqueBatch.push(text)
    }
    expandIndexes.push(uniqueIndex)
  }

  return { uniqueBatch, expandIndexes }
}

function expandDedupedBatchTranslations(uniqueTranslated: string[], expandIndexes: number[]): string[] {
  return expandIndexes.map((index) => uniqueTranslated[index] ?? '')
}

function addRenderedNavLabel(links: Map<string, Set<string>>, path: string, label: string): void {
  const normalized = normalizedTranslationValue(label)
  if (!normalized) return
  const labels = links.get(path) ?? new Set<string>()
  labels.add(normalized)
  links.set(path, labels)
}

function collectRenderedNavLinks(html: string): Map<string, Set<string>> {
  const links = new Map<string, Set<string>>()
  const pattern = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let match: RegExpExecArray | null

  while ((match = pattern.exec(html)) !== null) {
    const fullTag = match[0]
    const href = match[1]
    const normalizedPath = normalizeNavAnchorPath(href)
    if (!normalizedPath) continue

    const text = normalizedTranslationValue(match[2].replace(/<[^>]+>/g, ''))
    if (text) addRenderedNavLabel(links, normalizedPath, text)

    const openingTag = fullTag.slice(0, fullTag.indexOf('>') + 1)
    const ariaMatch = /\baria-label=["']([^"']+)["']/i.exec(openingTag)
    if (ariaMatch?.[1]) addRenderedNavLabel(links, normalizedPath, ariaMatch[1])
  }

  return links
}

function renderedNavLabelSetsOverlap(left: Set<string>, right: Set<string>): boolean {
  for (const label of left) {
    if (right.has(label)) return true
  }
  return false
}

function renderedNavLabelSetsEqual(left: Set<string>, right: Set<string>): boolean {
  if (left.size !== right.size) return false
  for (const label of left) {
    if (!right.has(label)) return false
  }
  return true
}

function assertNavSegmentTranslationGuard(segments: Segment[], translations: string[]): void {
  const translatedByPathSource = new Map<string, string>()

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]
    if (!isNavGuardSegment(segment) || !segment.anchorPath) continue

    const key = `${segment.anchorPath}\0${segment.text}`
    const translated = normalizedTranslationValue(translations[index] ?? '')
    const existing = translatedByPathSource.get(key)
    if (existing && existing !== translated) {
      throw new Error(`Inconsistent nav translation for ${segment.anchorPath} "${segment.text}"`)
    }
    translatedByPathSource.set(key, translated)
  }

  const entries = [...translatedByPathSource.entries()]
  for (let left = 0; left < entries.length; left += 1) {
    for (let right = left + 1; right < entries.length; right += 1) {
      const [leftKey, leftTranslation] = entries[left]
      const [rightKey, rightTranslation] = entries[right]
      const leftSource = leftKey.split('\0')[1] ?? ''
      const rightSource = rightKey.split('\0')[1] ?? ''
      if (leftSource === rightSource) continue
      if (leftTranslation === rightTranslation) {
        throw new Error(`Nav translation guard collapsed distinct labels "${leftSource}" and "${rightSource}" to "${leftTranslation}"`)
      }
    }
  }
}

function navLabelsCollide(sourceLinks: Map<string, Set<string>>, translatedLinks: Map<string, Set<string>>, path: string, otherPath: string): boolean {
  const sourceLabels = sourceLinks.get(path)
  const otherSourceLabels = sourceLinks.get(otherPath)
  if (!sourceLabels?.size || !otherSourceLabels?.size) return false
  if (renderedNavLabelSetsEqual(sourceLabels, otherSourceLabels)) return false

  const translatedLabels = translatedLinks.get(path)
  const otherTranslatedLabels = translatedLinks.get(otherPath)
  if (!translatedLabels?.size || !otherTranslatedLabels?.size) return false
  return renderedNavLabelSetsOverlap(translatedLabels, otherTranslatedLabels)
}

function assertRenderedNavLinkIntegrity(sourceHtml: string, translatedHtml: string): void {
  const sourceLinks = collectRenderedNavLinks(sourceHtml)
  const translatedLinks = collectRenderedNavLinks(translatedHtml)
  if (sourceLinks.size === 0 || translatedLinks.size === 0) return

  for (const path of NAV_GUARD_PATHS) {
    for (const otherPath of NAV_GUARD_PATHS) {
      if (otherPath === path) continue
      if (!navLabelsCollide(sourceLinks, translatedLinks, path, otherPath)) continue
      throw new Error(`Rendered nav labels for ${path} and ${otherPath} share the same translated text`)
    }
  }
}

function navGuardSegmentIndexes(segments: Segment[]): number[] {
  const indexes: number[] = []
  for (let index = 0; index < segments.length; index += 1) {
    if (isNavGuardSegment(segments[index])) indexes.push(index)
  }
  return indexes
}

/**
 * Make repeated nav labels (header, mobile menu, footer) translate consistently.
 * Returns how the guard was satisfied. Never throws on nav labels: a failed job is retried forever
 * and the page keeps serving the 503 English fallback.
 */
async function stabilizeNavGuardTranslations(
  segments: Segment[],
  translations: string[],
  translate: (text: string) => Promise<string>,
): Promise<{ outcome: 'ok' | 'retranslated' | 'english'; error?: string }> {
  try {
    assertNavSegmentTranslationGuard(segments, translations)
    return { outcome: 'ok' }
  } catch {
    // Retranslate below.
  }

  try {
    // Translate each distinct label once and reuse it; separate model calls can word the same label differently.
    const translatedByText = new Map<string, string>()
    for (const index of navGuardSegmentIndexes(segments)) {
      const text = segments[index].text
      let translated = translatedByText.get(text)
      if (translated === undefined) {
        translated = await translate(text)
        translatedByText.set(text, translated)
      }
      translations[index] = translated
    }
    assertNavSegmentTranslationGuard(segments, translations)
    return { outcome: 'retranslated' }
  } catch (error) {
    if (isRateLimitError(error) || isBudgetExceededError(error)) throw error
    // Covers both a guard failure and a translation call that rejects (for example after exhausted AI retries).
    for (const index of navGuardSegmentIndexes(segments)) {
      translations[index] = segments[index].text
    }
    return { outcome: 'english', error: errorMessage(error) }
  }
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function extractContentText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''

  return content
    .map((item) => {
      if (typeof item === 'string') return item
      const itemRecord = recordOf(item)
      return typeof itemRecord?.text === 'string' ? itemRecord.text : ''
    })
    .join('')
}

function extractChoiceText(choice: unknown): string {
  const choiceRecord = recordOf(choice)
  if (!choiceRecord) return ''
  if (typeof choiceRecord.text === 'string') return choiceRecord.text

  const message = recordOf(choiceRecord.message)
  return message ? extractContentText(message.content) : ''
}

function extractChoicesText(choices: unknown): string {
  if (!Array.isArray(choices)) return ''

  for (const choice of choices) {
    const text = extractChoiceText(choice)
    if (text) return text
  }
  return ''
}

function extractAiPayload(result: unknown): unknown {
  if (typeof result === 'string' || Array.isArray(result)) return result

  const record = recordOf(result)
  if (!record) return ''

  for (const key of ['response', 'text', 'result', 'output']) {
    const value = record[key]
    if (Array.isArray(value)) {
      const text = extractContentText(value)
      return text || value
    }
    if (typeof value === 'string' || Array.isArray(value) || recordOf(value)) return value
  }

  const choicesText = extractChoicesText(record.choices)
  return choicesText || record
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    const base = `${error.name}: ${error.message}`
    return error.stack ? `${base}\n${error.stack}` : base
  }
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}

function stripJsonFence(value: string): string {
  let trimmed = value.trim()
  const lowerTrimmed = trimmed.toLowerCase()

  if (lowerTrimmed.startsWith('```json')) {
    trimmed = trimmed.slice(7).trimStart()
  } else if (trimmed.startsWith('```')) {
    trimmed = trimmed.slice(3).trimStart()
  }

  if (trimmed.endsWith('```')) {
    trimmed = trimmed.slice(0, -3).trimEnd()
  }

  return trimmed
}

function extractJsonArray(value: string): string | null {
  const start = value.indexOf('[')
  const end = value.lastIndexOf(']')
  if (start === -1 || end <= start) return null
  return value.slice(start, end + 1)
}

function parseJsonValue(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function stringArrayFromUnknown(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : null
}

function translationArrayFromUnknown(value: unknown): string[] | null {
  const directArray = stringArrayFromUnknown(value)
  if (directArray) return directArray

  const record = recordOf(value)
  if (!record) return null

  for (const key of ['translations', 'translated', 'translatedTexts', 'items', 'result', 'response', 'data']) {
    const nestedArray = stringArrayFromUnknown(record[key])
    if (nestedArray) return nestedArray
  }

  return null
}

function parseTranslationArray(rawValue: unknown): string[] | null {
  const directArray = translationArrayFromUnknown(rawValue)
  if (directArray) return directArray
  if (typeof rawValue !== 'string') return null

  const trimmed = stripJsonFence(rawValue)
  const parsed = translationArrayFromUnknown(parseJsonValue(trimmed))
  if (parsed) return parsed

  const jsonArray = extractJsonArray(trimmed)
  return jsonArray ? translationArrayFromUnknown(parseJsonValue(jsonArray)) : null
}

function aiPayloadPreview(value: unknown): string {
  let text = ''
  if (typeof value === 'string') {
    text = value
  } else {
    try {
      text = JSON.stringify(value) ?? ''
    } catch {
      text = String(value)
    }
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, AI_OUTPUT_PREVIEW_CHARS)
}

function unquotePlainTranslation(value: string): string {
  const trimmed = stripJsonFence(value).trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const parsed = parseJsonValue(trimmed)
    if (typeof parsed === 'string') return parsed.trim()
  }
  return trimmed
}

function plainTranslationFromUnknown(value: unknown, depth = 0): string | null {
  if (depth > 3) return null
  if (typeof value === 'string') {
    const trimmed = stripJsonFence(value).trim()
    const parsed = parseJsonValue(trimmed)
    if (parsed !== null && typeof parsed !== 'string') {
      const nested = plainTranslationFromUnknown(parsed, depth + 1)
      if (nested) return nested
    }
    return unquotePlainTranslation(trimmed)
  }

  const array = stringArrayFromUnknown(value)
  if (array?.length === 1) return unquotePlainTranslation(array[0])

  const record = recordOf(value)
  if (!record) return null

  for (const key of ['translation', 'translated', 'translatedText', 'text', 'response', 'result', 'output', 'data']) {
    const nested = plainTranslationFromUnknown(record[key], depth + 1)
    if (nested) return nested
  }

  return null
}

function normalizedTranslationValue(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function shouldCheckUnchangedTranslation(value: string): boolean {
  const normalized = normalizedTranslationValue(value)
  if (normalized.length < 20 || !hasAsciiLetter(normalized)) return false
  if (/[`{}[\]|\\/@#$%^*_+=<>]/.test(normalized)) return false
  if (/\b(?:https?|mailto|tel):/i.test(normalized)) return false
  if (/\.(?:js|ts|tsx|jsx|json|md|mdx|css|html|yml|yaml)\b/i.test(normalized)) return false

  const words = normalized.match(/[A-Za-z][A-Za-z'-]*/g) ?? []
  if (words.length < 4) return false
  return true
}

function shouldEnforceTranslationLength(source: string): boolean {
  return source.trim().length > 0
}

function translationWordCount(value: string): number {
  const normalized = normalizedTranslationValue(value)
  if (!normalized) return 0
  const stripped = normalized.replace(/__CAPGO_KEEP_\d+__/g, ' ')
  const tokens = stripped.match(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu) ?? []
  return tokens.length
}

function shouldEnforceTranslationWordCount(source: string): boolean {
  const count = translationWordCount(source)
  return count >= 2 && count <= TRANSLATION_WORD_COUNT_MAX_SOURCE_WORDS
}

function translationWordCountViolation(source: string, translated: string, targetLanguage = ''): boolean {
  if (!shouldEnforceTranslationWordCount(source)) return false
  if (COMPACT_TRANSLATION_TARGETS.has(targetLanguage)) return false
  const delta = Math.abs(translationWordCount(source) - translationWordCount(translated))
  return delta > TRANSLATION_WORD_COUNT_MAX_DELTA
}

function translationCharacterLengthViolation(source: string, translated: string, targetLanguage = ''): boolean {
  if (!shouldEnforceTranslationLength(source)) return false
  const sourceLen = source.length
  const translatedLen = translated.length
  if (sourceLen < 12) return translatedLen > sourceLen + 8
  const deferMaxLengthToWordCount = shouldEnforceTranslationWordCount(source) && sourceLen <= 32
  if (!deferMaxLengthToWordCount && translatedLen > sourceLen * TRANSLATION_LENGTH_MAX_RATIO) return true
  if (COMPACT_TRANSLATION_TARGETS.has(targetLanguage)) return false
  return translatedLen < sourceLen * TRANSLATION_LENGTH_MIN_RATIO
}

function translationLengthViolation(source: string, translated: string, targetLanguage = ''): boolean {
  return translationCharacterLengthViolation(source, translated, targetLanguage)
}

function pickShortestWordCountCandidate(source: string, candidates: readonly string[]): string {
  const unique = [...new Set(candidates.map((candidate) => candidate.trim()).filter(Boolean))]
  if (unique.length === 0) return source

  const sourceWords = translationWordCount(source)
  return unique.sort((left, right) => {
    const leftWords = translationWordCount(left)
    const rightWords = translationWordCount(right)
    if (leftWords !== rightWords) return leftWords - rightWords

    const leftDelta = Math.abs(sourceWords - leftWords)
    const rightDelta = Math.abs(sourceWords - rightWords)
    if (leftDelta !== rightDelta) return leftDelta - rightDelta

    return left.length - right.length
  })[0]
}

function rememberWordCountCandidate(candidates: string[], source: string, translated: string, targetLanguage: string): boolean {
  if (translationCharacterLengthViolation(source, translated, targetLanguage)) return false
  candidates.push(translated)
  return !translationWordCountViolation(source, translated, targetLanguage)
}

function guardTranslationLength(source: string, translated: string, targetLanguage = ''): string {
  return translationCharacterLengthViolation(source, translated, targetLanguage) ? source : translated
}

function guardTranslatedBatchLengths(batch: string[], translated: string[], targetLanguage = ''): string[] {
  return batch.map((source, index) => guardTranslationLength(source, translated[index] ?? source, targetLanguage))
}

function assertTranslatedBatch(targetLanguage: string, batch: string[], translated: string[]): void {
  const candidates = batch
    .map((source, index) => ({
      source: normalizedTranslationValue(source),
      translated: normalizedTranslationValue(translated[index] ?? ''),
    }))
    .filter(({ source }) => shouldCheckUnchangedTranslation(source))

  if (candidates.length < 6) return

  const unchanged = candidates.filter(({ source, translated: target }) => source === target).length
  if (unchanged / candidates.length >= 0.6) {
    throw new Error(`Translation model left ${unchanged}/${candidates.length} ${targetLanguage} strings unchanged`)
  }
}

function bodyTranslationStats(segments: Segment[], translations: string[]): { candidateCount: number; changedCount: number } {
  const candidates = segments
    .map((segment, index) => ({
      source: normalizedTranslationValue(segment.text),
      translated: normalizedTranslationValue(translations[index] ?? ''),
      inBody: segment.inBody,
    }))
    .filter(({ source, inBody }) => inBody && shouldCheckUnchangedTranslation(source))

  return {
    candidateCount: candidates.length,
    changedCount: candidates.filter(({ source, translated }) => source !== translated).length,
  }
}

function assertTranslatedBody(targetLanguage: string, segments: Segment[], translations: string[]): void {
  const { candidateCount, changedCount } = bodyTranslationStats(segments, translations)
  if (candidateCount > 0 && changedCount === 0) {
    throw new Error(`Translation produced no changed body strings for ${targetLanguage}`)
  }
}

function isProtectedTokenBoundary(value: string, index: number): boolean {
  if (index < 0 || index >= value.length) return true
  const code = value.charCodeAt(index)
  return !((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 48 && code <= 57))
}

function protectedTokenAt(value: string, index: number): string | null {
  for (const pattern of PROTECTED_TRANSLATION_PATTERNS) {
    pattern.lastIndex = index
    const matched = pattern.exec(value)?.[0]
    if (matched && isProtectedTokenBoundary(value, index - 1) && isProtectedTokenBoundary(value, index + matched.length)) return matched
  }
  for (const token of CASE_SENSITIVE_PROTECTED_TRANSLATION_TOKENS) {
    if (!value.startsWith(token, index)) continue
    if (!isProtectedTokenBoundary(value, index - 1) || !isProtectedTokenBoundary(value, index + token.length)) continue
    return token
  }
  const lowerValue = value.toLowerCase()
  for (const token of PROTECTED_TRANSLATION_TOKENS) {
    if (!lowerValue.startsWith(token.toLowerCase(), index)) continue
    const matched = value.slice(index, index + token.length)
    if (!isProtectedTokenBoundary(value, index - 1) || !isProtectedTokenBoundary(value, index + matched.length)) continue
    return matched
  }
  return null
}

function hasStrayPlaceholder(source: string, candidate: string): boolean {
  if (!matchesCorruptedPlaceholder(candidate)) return false
  return !matchesCorruptedPlaceholder(source)
}

function localeForTargetLanguage(targetLanguage: string): Locale | null {
  if (isSupportedLocale(targetLanguage)) return targetLanguage
  for (const locale of SUPPORTED_LOCALES) {
    if (LANGUAGE_NAMES[locale] === targetLanguage) return locale
  }
  return null
}

function decodeNumericCharacterReferences(value: string): string {
  return value.replace(/&#(?:(\d{1,7})|x([0-9a-f]{1,6}));/gi, (match, decimal?: string, hex?: string) => {
    const codePoint = decimal !== undefined ? Number.parseInt(decimal, 10) : Number.parseInt(hex ?? '', 16)
    return Number.isFinite(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match
  })
}

function hasUnexpectedScript(source: string, translated: string, targetLanguage: string): boolean {
  const locale = localeForTargetLanguage(targetLanguage)
  if (!locale) return false
  const decodedSource = decodeNumericCharacterReferences(source)
  const decodedTranslated = decodeNumericCharacterReferences(translated)
  for (const script of DISALLOWED_SCRIPTS_BY_LOCALE[locale]) {
    const pattern = SCRIPT_PATTERNS[script]
    if (pattern.test(decodedTranslated) && !pattern.test(decodedSource)) return true
  }
  return false
}

function isUsableTranslatedSegment(source: string, translated: string, locale: Locale): boolean {
  if (!translated.trim()) return false
  if (hasStrayPlaceholder(source, translated)) return false
  if (hasUnexpectedScript(source, translated, locale)) return false
  if (translatedTextAdvertisesRefundGuaranteeMarketing(translated, locale)) return false
  return true
}

function protectTranslationTokens(value: string): {
  text: string
  restore(translated: string): string
  restoreOrSource(translated: string): { text: string; missingTokens: string[] }
} {
  let text = ''
  const replacements: [string, string][] = []

  for (let index = 0; index < value.length;) {
    const token = protectedTokenAt(value, index)
    if (!token) {
      text += value[index]
      index += 1
      continue
    }

    const placeholder = `__CAPGO_KEEP_${replacements.length}__`
    replacements.push([placeholder, token])
    text += placeholder
    index += token.length
  }

  // Models sometimes pad, strip, or convert underscores around placeholders
  // ("/____CAPGO_KEEP_1__", "CAPGO_KEEP_0", "_CAPGO_KEEP_0_", "＿＿CAPGO_KEEP_0＿＿").
  // Normalize valid indices back to __CAPGO_KEEP_N__ unless the source itself already
  // contained a placeholder-like token or has underscores touching a placeholder.
  const sourceHasPaddedPlaceholder = /___CAPGO_KEEP_|CAPGO_KEEP_\d+___/.test(text) || matchesCorruptedPlaceholder(value)
  const normalizePlaceholderIndex = (match: string, indexText: string): string => {
    const index = Number.parseInt(indexText, 10)
    return index >= 0 && index < replacements.length ? `__CAPGO_KEEP_${index}__` : match
  }
  const normalizePlaceholders = (translated: string) => {
    if (sourceHasPaddedPlaceholder || replacements.length === 0) return translated
    // First normalize padded canonical placeholders even when directly followed by a target-language
    // suffix (e.g. "____CAPGO_KEEP_0__s Funktionen"), then normalize boundary-delimited stripped/fullwidth forms.
    return translated
      .replace(/[_＿]{2,8}CAPGO_KEEP_(\d{1,4})[_＿]{2,8}/g, normalizePlaceholderIndex)
      .replace(/(?<![a-z0-9_＿])[_＿]{0,8}CAPGO[_＿]{1,4}KEEP[_＿]{1,4}(\d{1,4})[_＿]{0,8}(?![a-z0-9_＿])/gi, normalizePlaceholderIndex)
  }

  return {
    text,
    restore(translated: string): string {
      let restored = normalizePlaceholders(translated)
      for (const [placeholder, token] of replacements) {
        if (!restored.includes(placeholder)) throw new Error(`Translation dropped protected token: ${token}`)
        restored = restored.split(placeholder).join(token)
      }
      if (STRAY_PLACEHOLDER_PATTERN.test(restored) || hasStrayPlaceholder(value, restored)) {
        throw new Error('Translation dropped protected token: stray placeholder')
      }
      return restored
    },
    restoreOrSource(translated: string): { text: string; missingTokens: string[] } {
      let restored = normalizePlaceholders(translated)
      const missingTokens: string[] = []
      for (const [placeholder, token] of replacements) {
        if (!restored.includes(placeholder)) {
          missingTokens.push(token)
          continue
        }
        restored = restored.split(placeholder).join(token)
      }
      if (STRAY_PLACEHOLDER_PATTERN.test(restored) || hasStrayPlaceholder(value, restored)) missingTokens.push('stray placeholder')
      return missingTokens.length > 0 ? { text: value, missingTokens } : { text: restored, missingTokens }
    },
  }
}

// Items are keyed by id instead of returned as an array: with arrays, a dropped or merged
// item shifted every later translation onto the wrong segment (and leaked placeholders).
function translationItemId(index: number): string {
  return `t${index}`
}

function translationBatchJsonSchema(batchLength: number): Record<string, unknown> {
  const ids = Array.from({ length: batchLength }, (_, index) => translationItemId(index))
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      translations: {
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(ids.map((id) => [id, { type: 'string' }])),
        required: ids,
      },
    },
    required: ['translations'],
  }
}

function keyedTranslationsFromUnknown(value: unknown, batchLength: number): string[] | null {
  const record = recordOf(value)
  const translations = recordOf(record?.translations) ?? record
  if (!translations) return null
  const keyed = Array.from({ length: batchLength }, (_, index) => translations[translationItemId(index)])
  return keyed.every((item): item is string => typeof item === 'string') ? keyed : null
}

function parseKeyedTranslations(rawValue: unknown, batchLength: number): string[] | null {
  const direct = keyedTranslationsFromUnknown(rawValue, batchLength)
  if (direct) return direct
  if (typeof rawValue === 'string') {
    const parsed = keyedTranslationsFromUnknown(parseJsonValue(stripJsonFence(rawValue)), batchLength)
    if (parsed) return parsed
  }
  return parseTranslationArray(rawValue)
}

function aiRequestOptions(model: string): { chat_template_kwargs?: { enable_thinking: boolean }; reasoning_effort?: 'none' } {
  if (model.startsWith('@cf/deepseek-ai/deepseek-v4')) return { reasoning_effort: 'none' }
  return THINKING_MODEL_PREFIXES.some((prefix) => model.startsWith(prefix)) ? { chat_template_kwargs: { enable_thinking: false } } : {}
}

function translationBriefSystemHint(targetLanguage: string): string {
  return [
    `You are a senior native ${targetLanguage} software localizer for Capgo, a developer-tools company. The result must read as if a native developer wrote it in ${targetLanguage}: translate meaning, not words.`,
    'Placeholders like __CAPGO_KEEP_0__ stand for names such as Capgo or Live Update: move them wherever target-language word order needs them (for example "Live Update data" becomes "Données Live Update" in French).',
    'Never translate CLI commands, code, or terminal output such as "capgo bundle upload" or "npx @capgo/cli".',
  ].join(' ')
}

// Some models emit typographic hyphens and spaces (U+2011, U+202F) that break search and copy-paste.
function normalizeTranslatedText(text: string): string {
  return text.replace(/\u2011/g, '-').replace(/\u202F/g, '\u00A0')
}

function translationContextSystemHint(): string {
  return 'When an item includes a "context" field, use that UI/page context to disambiguate short or overloaded English words (for example Home, Support, Channel, Bundle, Update, Open, Free) and keep tone appropriate for that surface.'
}

function translationGrammarSystemHint(): string {
  return 'Prefer natural native phrasing over literal calques. Apply correct target-language grammar and morphology. For French, always elide singular articles before a vowel (l’attente, not la attente). Do not elide before aspirate h (la haute, le héros).'
}

function translationLengthSystemHint(): string {
  return 'Keep each translation about the same length as the source (similar character count, roughly within ±30%). For headings, titles, buttons, navigation labels, and other short UI copy (about 2–24 source words), keep the translated word count within ±3 words of the source. Do not expand short UI labels, buttons, nav items, table headers, or headings into longer sentences. Over-long translations break Capgo page layouts and UI spacing.'
}

/** Fix unelided French le/la before a vowel (e.g. "la attente" → "l’attente").
 * Vowels only — aspirate-h words (haute, héros, haricot…) must keep le/la. */
function applyFrenchArticleElision(text: string): string {
  return text.replace(/\b([Ll])([ae])\s+([aeiouàâäæéèêëïîôœùûüAEIOUÀÂÄÆÉÈÊËÏÎÔŒÙÛÜ])/gu, '$1\u2019$3')
}

function polishTranslatedText(targetLanguage: string, text: string): string {
  const normalized = normalizeTranslatedText(text)
  if (targetLanguage === 'French') return applyFrenchArticleElision(normalized)
  return normalized
}

type DailyAiBudgetRecord = {
  day: string
  calls: number
  tokens: number
}

type DailyAiBudgetResponse = {
  allowed: boolean
  day: string
  calls: number
  tokens: number
  callLimit: number
  tokenLimit: number
  resetAt: number
}

class TranslationBudgetExceededError extends Error {
  readonly day: string
  readonly calls: number
  readonly tokens: number
  readonly callLimit: number
  readonly tokenLimit: number
  readonly resetAt: number

  constructor(status: DailyAiBudgetResponse) {
    super(`Daily Workers AI translation budget exceeded for ${status.day} (calls=${status.calls}/${status.callLimit}, tokens=${status.tokens}/${status.tokenLimit})`)
    this.name = 'TranslationBudgetExceededError'
    this.day = status.day
    this.calls = status.calls
    this.tokens = status.tokens
    this.callLimit = status.callLimit
    this.tokenLimit = status.tokenLimit
    this.resetAt = status.resetAt
  }
}

function isBudgetExceededError(error: unknown): error is TranslationBudgetExceededError {
  return error instanceof TranslationBudgetExceededError
}

function utcDayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10)
}

function nextUtcDayStartMs(now = Date.now()): number {
  const date = new Date(now)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
}

function parseBudgetLimit(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback
  const parsed = Number.parseInt(raw.trim(), 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback
}

function dailyAiBudgetLimits(env: Env): { callLimit: number; tokenLimit: number } {
  return {
    callLimit: parseBudgetLimit(env.TRANSLATION_DAILY_AI_CALL_LIMIT, DEFAULT_DAILY_AI_CALL_LIMIT),
    tokenLimit: parseBudgetLimit(env.TRANSLATION_DAILY_AI_TOKEN_LIMIT, DEFAULT_DAILY_AI_TOKEN_LIMIT),
  }
}

function estimateAiCallTokens(messages: readonly AiMessage[], maxTokens: number): number {
  let totalChars = 0
  let userChars = 0
  for (const message of messages) {
    totalChars += message.content.length
    if (message.role === 'user') userChars += message.content.length
  }
  const inputTokens = Math.max(1, Math.ceil(totalChars / 3.5))
  const estimatedOutputTokens = Math.min(maxTokens, Math.max(32, Math.ceil(userChars / 2.5) + 64))
  return inputTokens + estimatedOutputTokens
}

const isolateDailyAiBudgetByEnv = new WeakMap<object, DailyAiBudgetRecord>()
type CachedBudgetExhaustion = { status: DailyAiBudgetResponse; expiresAt: number }
const isolateDailyAiBudgetExhaustedByEnv = new WeakMap<object, CachedBudgetExhaustion>()
const isolateDailyAiBudgetAvailableUntilByEnv = new WeakMap<object, { day: string; callLimit: number; tokenLimit: number; expiresAt: number }>()

function budgetExhaustedCacheKey(day: string, callLimit: number, tokenLimit: number): Request {
  return new Request(`https://__capgo_translation_budget_exhausted/${day}/${callLimit}/${tokenLimit}`)
}

function isBudgetHardLimitReached(status: DailyAiBudgetResponse): boolean {
  return (status.callLimit > 0 && status.calls >= status.callLimit) || (status.tokenLimit > 0 && status.tokens >= status.tokenLimit)
}

async function rememberDailyAiBudgetExhausted(env: Env, status: DailyAiBudgetResponse, now = Date.now(), options?: { shareEdgeCache?: boolean }): Promise<void> {
  if (!isBudgetHardLimitReached(status)) return
  isolateDailyAiBudgetAvailableUntilByEnv.delete(env)
  const remainingSeconds = Math.floor((status.resetAt - now) / 1000)
  if (remainingSeconds <= 0) return
  const ttlSeconds = Math.min(BUDGET_EXHAUSTED_CACHE_SECONDS, remainingSeconds)
  const expiresAt = Math.min(now + ttlSeconds * 1000, status.resetAt)
  const exhaustedStatus: DailyAiBudgetResponse = { ...status, allowed: false }
  isolateDailyAiBudgetExhaustedByEnv.set(env, {
    status: exhaustedStatus,
    expiresAt,
  })
  if (options?.shareEdgeCache === false) return
  const edgeCache = defaultCache()
  if (edgeCache) {
    await edgeCache
      .put(
        budgetExhaustedCacheKey(status.day, status.callLimit, status.tokenLimit),
        new Response(JSON.stringify({ ...exhaustedStatus, expiresAt }), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': `public, max-age=${ttlSeconds}`,
          },
        }),
      )
      .catch(() => {})
  }
}

async function knownDailyAiBudgetExhaustion(env: Env, now = Date.now()): Promise<DailyAiBudgetResponse | null> {
  const { callLimit, tokenLimit } = dailyAiBudgetLimits(env)
  if (callLimit === 0 && tokenLimit === 0) return null
  const day = utcDayKey(now)

  const isolateCached = isolateDailyAiBudgetExhaustedByEnv.get(env)
  if (isolateCached) {
    if (
      isolateCached.expiresAt > now &&
      isolateCached.status.day === day &&
      isolateCached.status.callLimit === callLimit &&
      isolateCached.status.tokenLimit === tokenLimit &&
      isolateCached.status.resetAt > now
    ) {
      return isolateCached.status
    }
    isolateDailyAiBudgetExhaustedByEnv.delete(env)
  }

  const edgeCache = defaultCache()
  if (!edgeCache) return null
  try {
    const edgeHit = await edgeCache.match(budgetExhaustedCacheKey(day, callLimit, tokenLimit))
    if (!edgeHit) return null
    const parsed = parseStoredJson(await edgeHit.text()) as (Partial<DailyAiBudgetResponse> & { expiresAt?: unknown }) | null
    if (
      !parsed ||
      parsed.day !== day ||
      parsed.callLimit !== callLimit ||
      parsed.tokenLimit !== tokenLimit ||
      typeof parsed.resetAt !== 'number' ||
      parsed.resetAt <= now ||
      typeof parsed.calls !== 'number' ||
      typeof parsed.tokens !== 'number'
    ) {
      return null
    }
    const status: DailyAiBudgetResponse = {
      allowed: false,
      day: parsed.day,
      calls: parsed.calls,
      tokens: parsed.tokens,
      callLimit: parsed.callLimit,
      tokenLimit: parsed.tokenLimit,
      resetAt: parsed.resetAt,
    }
    if (!isBudgetHardLimitReached(status)) return null
    const storedExpiry = typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : now + BUDGET_EXHAUSTED_CACHE_SECONDS * 1000
    const expiresAt = Math.min(storedExpiry, status.resetAt)
    if (expiresAt <= now) return null
    isolateDailyAiBudgetExhaustedByEnv.set(env, { status, expiresAt })
    return status
  } catch {
    return null
  }
}

async function peekDailyAiBudgetStatus(env: Env, options?: { allowPositiveIsolateCache?: boolean }): Promise<DailyAiBudgetResponse | null> {
  const cachedExhaustion = await knownDailyAiBudgetExhaustion(env)
  if (cachedExhaustion) return cachedExhaustion
  const { callLimit, tokenLimit } = dailyAiBudgetLimits(env)
  if (callLimit === 0 && tokenLimit === 0) return null
  const now = Date.now()
  const day = utcDayKey(now)
  if (options?.allowPositiveIsolateCache) {
    const avail = isolateDailyAiBudgetAvailableUntilByEnv.get(env)
    if (avail && avail.expiresAt > now && avail.day === day && avail.callLimit === callLimit && avail.tokenLimit === tokenLimit) {
      return null
    }
  }
  if (!env.TRANSLATION_COORDINATOR) {
    const existing = isolateDailyAiBudgetByEnv.get(env)
    const current: DailyAiBudgetRecord = existing && existing.day === day ? existing : { day, calls: 0, tokens: 0 }
    const allowed = (callLimit === 0 || current.calls < callLimit) && (tokenLimit === 0 || current.tokens < tokenLimit)
    const status: DailyAiBudgetResponse = { allowed, day, calls: current.calls, tokens: current.tokens, callLimit, tokenLimit, resetAt: nextUtcDayStartMs(now) }
    if (isBudgetHardLimitReached(status)) await rememberDailyAiBudgetExhausted(env, status, now, { shareEdgeCache: false })
    return status
  }
  try {
    const id = env.TRANSLATION_COORDINATOR.idFromName(DAILY_AI_BUDGET_COORDINATOR_NAME)
    const response = await env.TRANSLATION_COORDINATOR.get(id).fetch('https://translation-coordinator/budget/status', {
      method: 'POST',
      body: JSON.stringify({ callLimit, tokenLimit }),
    })
    if (!response.ok) return null
    const status = (await response.json()) as DailyAiBudgetResponse
    if (isBudgetHardLimitReached(status)) await rememberDailyAiBudgetExhausted(env, status, now)
    else if (status.allowed && options?.allowPositiveIsolateCache) {
      isolateDailyAiBudgetAvailableUntilByEnv.set(env, {
        day,
        callLimit,
        tokenLimit,
        expiresAt: Math.min(now + BUDGET_AVAILABLE_ISOLATE_MS, status.resetAt),
      })
    }
    return status
  } catch {
    return null
  }
}

function consumeIsolateDailyAiBudget(env: Env, estimatedTokens: number, callLimit: number, tokenLimit: number, now = Date.now()): DailyAiBudgetResponse {
  const day = utcDayKey(now)
  const resetAt = nextUtcDayStartMs(now)
  const existing = isolateDailyAiBudgetByEnv.get(env)
  const current: DailyAiBudgetRecord = existing && existing.day === day ? existing : { day, calls: 0, tokens: 0 }
  if ((callLimit > 0 && current.calls + 1 > callLimit) || (tokenLimit > 0 && current.tokens + estimatedTokens > tokenLimit)) {
    return { allowed: false, day, calls: current.calls, tokens: current.tokens, callLimit, tokenLimit, resetAt }
  }
  const next: DailyAiBudgetRecord = { day, calls: current.calls + 1, tokens: current.tokens + estimatedTokens }
  isolateDailyAiBudgetByEnv.set(env, next)
  return { allowed: true, day, calls: next.calls, tokens: next.tokens, callLimit, tokenLimit, resetAt }
}

async function consumeDailyAiBudget(env: Env, estimatedTokens: number): Promise<void> {
  const { callLimit, tokenLimit } = dailyAiBudgetLimits(env)
  if (callLimit === 0 && tokenLimit === 0) return

  const cachedExhaustion = await knownDailyAiBudgetExhaustion(env)
  if (cachedExhaustion) throw new TranslationBudgetExceededError(cachedExhaustion)

  let status: DailyAiBudgetResponse
  let authoritative = false
  if (env.TRANSLATION_COORDINATOR) {
    try {
      const id = env.TRANSLATION_COORDINATOR.idFromName(DAILY_AI_BUDGET_COORDINATOR_NAME)
      const response = await env.TRANSLATION_COORDINATOR.get(id).fetch('https://translation-coordinator/budget/consume', {
        method: 'POST',
        body: JSON.stringify({ tokens: estimatedTokens, callLimit, tokenLimit }),
      })
      if (!response.ok) throw new Error(`Daily AI budget check failed: ${response.status}`)
      status = (await response.json()) as DailyAiBudgetResponse
      authoritative = true
    } catch (error) {
      // Fail open on transient coordinator errors so a DO blip doesn't halt translations,
      // while still guarding the local isolate with the isolate budget tracker.
      // Never publish fallback exhaustion to shared/isolate exhaustion caches so subsequent
      // calls retry the coordinator once it recovers.
      console.warn('Daily AI budget coordinator unavailable; using isolate tracker', { error: errorMessage(error) })
      status = consumeIsolateDailyAiBudget(env, estimatedTokens, callLimit, tokenLimit)
    }
  } else {
    status = consumeIsolateDailyAiBudget(env, estimatedTokens, callLimit, tokenLimit)
  }

  if (isBudgetHardLimitReached(status)) {
    if (authoritative) {
      await rememberDailyAiBudgetExhausted(env, status)
    } else if (!env.TRANSLATION_COORDINATOR) {
      await rememberDailyAiBudgetExhausted(env, status, Date.now(), { shareEdgeCache: false })
    }
  }
  if (!status.allowed) throw new TranslationBudgetExceededError(status)
}

// Optional second pass (TRANSLATION_REVIEW_MODEL): a reviewer model fixes the drafts
// against the same style guide, with reasoning disabled for structured output. Any failure keeps the drafts,
// flagged as unreviewed so they are not stored in translation memory.
async function reviewTranslatedBatch(env: Env, targetLanguage: string, items: ReviewItem[], drafts: string[]): Promise<{ translations: string[]; reviewed: boolean }> {
  const reviewModel = env.TRANSLATION_REVIEW_MODEL?.trim()
  if (!reviewModel) return { translations: drafts, reviewed: true }
  try {
    return { translations: await reviewTranslatedBatchWithModel(env, reviewModel, targetLanguage, items, drafts), reviewed: true }
  } catch (error) {
    if (isRateLimitError(error) || isBudgetExceededError(error)) throw error
    console.warn('Translation review failed; keeping drafts', { targetLanguage, reviewModel, error: errorMessage(error) })
    return { translations: drafts, reviewed: false }
  }
}

// True when the translation has exactly the source's placeholders, none dropped, repeated, corrupted, or invented.
function keepsTranslationPlaceholders(source: string, translated: string): boolean {
  const placeholders = (value: string) => (value.match(STRAY_PLACEHOLDER_GLOBAL_PATTERN) ?? []).sort().join()
  if (placeholders(source) !== placeholders(translated)) return false
  const strippedSource = source.replace(STRAY_PLACEHOLDER_GLOBAL_PATTERN, ' ')
  const strippedTranslated = translated.replace(STRAY_PLACEHOLDER_GLOBAL_PATTERN, ' ')
  return !hasStrayPlaceholder(strippedSource, strippedTranslated)
}

type ReviewItem = { id: string; text: string; context?: string }

async function reviewTranslatedBatchWithModel(env: Env, reviewModel: string, targetLanguage: string, items: ReviewItem[], drafts: string[]): Promise<string[]> {
  const messages: AiMessage[] = [
    {
      role: 'system',
      content: [
        `You are a senior native ${targetLanguage} reviewer for Capgo website copy. Each item has the English text, optional context, and a draft ${targetLanguage} translation.`,
        'Fix mistranslations, wrong terminology, literal or unnatural phrasing, grammar and agreement errors, English Title Case, untranslated English, and translated product names. Keep the draft when it is already correct and natural.',
        translationLengthSystemHint(),
        'Copy every placeholder like __CAPGO_KEEP_0__ exactly as written.',
        translationStyleGuide(targetLanguage),
        `Return a JSON object with exactly one key named "translations" mapping every item id to the final translation.`,
      ].join(' '),
    },
    {
      role: 'user',
      content: JSON.stringify({ targetLanguage, items: items.map((item, index) => ({ ...item, draft: drafts[index] })) }),
    },
  ]
  await consumeDailyAiBudget(env, estimateAiCallTokens(messages, 16384))
  const result = await env.AI.run(reviewModel, {
    ...aiRequestOptions(reviewModel),
    temperature: 0,
    max_tokens: 16384,
    response_format: {
      type: 'json_schema',
      json_schema: translationBatchJsonSchema(items.length),
    },
    messages,
  })
  const payload = extractAiPayload(result)
  const reviewed = keyedTranslationsFromUnknown(typeof payload === 'string' ? parseJsonValue(stripJsonFence(payload)) : payload, items.length)
  if (!reviewed) throw new Error('Review model returned invalid JSON')
  // A reviewed item that drops/corrupts a placeholder or introduces a foreign script keeps its draft instead of falling back to English.
  return reviewed.map((text, index) =>
    text.trim() && keepsTranslationPlaceholders(items[index].text, text) && !hasUnexpectedScript(items[index].text, text, targetLanguage) ? text : drafts[index],
  )
}

// notRemembered collects the sources whose output is a fallback (English source, unreviewed
// draft), so translation memory does not store it.
async function translateBatchWithJsonMode(env: Env, targetLanguage: string, batch: string[], pagePath = '', notRemembered?: Set<string>): Promise<string[]> {
  const model = env.TRANSLATION_MODEL || DEFAULT_MODEL
  let lastError: Error | null = null
  const { uniqueBatch, expandIndexes } = dedupeBatchForTranslation(batch)
  const protectedBatch = uniqueBatch.map((text) => protectTranslationTokens(text))
  const contexts = resolveTranslationContexts(uniqueBatch)

  for (let attempt = 1; attempt <= TRANSLATION_MODEL_ATTEMPTS; attempt += 1) {
    let payload: unknown = ''
    try {
      const items = protectedBatch.map((item, index) => {
        const context = contexts[index]
        return context ? { id: translationItemId(index), text: item.text, context } : { id: translationItemId(index), text: item.text }
      })

      const messages: AiMessage[] = [
        {
          role: 'system',
          content: [
            'You translate Capgo website copy for the target locale.',
            translationBriefSystemHint(targetLanguage),
            'Translate naturally for the user cultural context; adapt idioms, grammar, tone, and phrasing instead of translating word for word.',
            'Translate every human-readable label, heading, sentence, and paragraph into the target language, including short navigation labels.',
            translationContextSystemHint(),
            translationGrammarSystemHint(),
            translationLengthSystemHint(),
            'Preserve brand names, product names, developer terms, URLs, code identifiers, file paths, package names, language codes, numbers, punctuation, and whitespace meaning.',
            `Do not translate or transliterate literal tokens such as ${[...PROTECTED_TRANSLATION_TOKENS, ...CASE_SENSITIVE_PROTECTED_TRANSLATION_TOKENS].join(', ')}, package names, command names, and framework names.`,
            'Source text may include placeholders like __CAPGO_KEEP_0__. Copy every placeholder exactly as written; placeholders are restored after translation.',
            translationStyleGuide(targetLanguage),
            // Keep the entire system prompt static per locale (batch keys are enforced by response_format.json_schema)
            // so Workers AI prefix caching serves it at the cached-input token rate.
            `Return a JSON object with exactly one key named "translations". Its value must be an object mapping every input item id (${translationItemId(0)}, ${translationItemId(1)}, ...) to the translated text of that item only. Do not return Markdown, comments, or explanations.`,
            attempt > 1 ? 'Your previous response was rejected. Fix the format and return only the JSON object matching the schema.' : '',
          ]
            .filter(Boolean)
            .join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify({
            targetLanguage,
            pagePath: pagePath || undefined,
            items,
          }),
        },
      ]
      await consumeDailyAiBudget(env, estimateAiCallTokens(messages, 8192))
      const result = await env.AI.run(model, {
        ...aiRequestOptions(model),
        temperature: 0,
        max_tokens: 8192,
        response_format: {
          type: 'json_schema',
          json_schema: translationBatchJsonSchema(uniqueBatch.length),
        },
        messages,
      })

      payload = extractAiPayload(result)
      const drafted = parseKeyedTranslations(payload, uniqueBatch.length)
      const review = drafted && drafted.length === uniqueBatch.length ? await reviewTranslatedBatch(env, targetLanguage, items, drafted) : null
      const translated = review ? review.translations : drafted
      const fallbackSources = new Set<string>(review && !review.reviewed ? uniqueBatch : [])
      if (!translated) {
        lastError = new Error(`Translation model returned invalid JSON for ${targetLanguage}`)
      } else if (translated.length !== uniqueBatch.length) {
        lastError = new Error(`Translation model returned ${translated.length} strings for ${uniqueBatch.length} ${targetLanguage} strings`)
      } else {
        const restored = translated.map((text, index) => {
          const result = protectedBatch[index].restoreOrSource(text)
          if (result.missingTokens.length > 0) {
            fallbackSources.add(uniqueBatch[index])
            console.warn('Translation kept source after protected token drop', {
              targetLanguage,
              index,
              missingTokens: result.missingTokens,
              sourcePreview: aiPayloadPreview(uniqueBatch[index]),
              outputPreview: aiPayloadPreview(text),
            })
          }
          return polishTranslatedText(targetLanguage, result.text)
        })
        assertTranslatedBatch(targetLanguage, uniqueBatch, restored)
        const guarded = guardTranslatedBatchLengths(uniqueBatch, restored, targetLanguage)
        const retryEntries: Array<{ index: number; source: string; seedCandidate?: string; retryUnexpectedScript?: boolean }> = []
        for (let index = 0; index < guarded.length; index += 1) {
          const source = uniqueBatch[index]
          if (guarded[index] !== restored[index]) fallbackSources.add(source)
          if (fallbackSources.has(source)) continue
          if (hasUnexpectedScript(source, guarded[index], targetLanguage)) {
            console.warn('Translation contained unexpected script; retrying single segment', {
              targetLanguage,
              index,
              sourcePreview: aiPayloadPreview(source),
              outputPreview: aiPayloadPreview(guarded[index]),
            })
            retryEntries.push({ index, source, retryUnexpectedScript: true })
            continue
          }
          // Only re-run a single-text call when the batch translation actually violated the short-copy
          // word-count window. Unchanged proper nouns/names and already-flagged fallbacks must not
          // burn extra ~850-token single-string AI calls.
          if (!translationWordCountViolation(source, guarded[index], targetLanguage)) continue
          retryEntries.push({ index, source, seedCandidate: guarded[index] })
        }
        await mapWithConcurrency(retryEntries, 4, async ({ index, source, seedCandidate, retryUnexpectedScript }) => {
          guarded[index] = await translateSingleText(env, targetLanguage, source, pagePath, seedCandidate, fallbackSources, retryUnexpectedScript)
        })
        for (const source of fallbackSources) notRemembered?.add(source)
        return expandDedupedBatchTranslations(guarded, expandIndexes)
      }
    } catch (error) {
      if (isRateLimitError(error) || isBudgetExceededError(error)) throw error
      lastError = error instanceof Error ? error : new Error(errorMessage(error))
    }

    console.warn('Translation model response rejected', {
      targetLanguage,
      attempt,
      maxAttempts: TRANSLATION_MODEL_ATTEMPTS,
      batchSize: batch.length,
      uniqueBatchSize: uniqueBatch.length,
      error: lastError.message,
      outputPreview: aiPayloadPreview(payload),
    })
  }

  throw new Error(`Translation JSON mode failed for ${targetLanguage}: ${lastError?.message ?? 'unknown error'}`)
}

const isolateTranslationMemory = new Map<string, string>()

function rememberInIsolate(key: string, translated: string): void {
  if (isolateTranslationMemory.size >= TRANSLATION_MEMORY_ISOLATE_ENTRIES) {
    const oldestKey = isolateTranslationMemory.keys().next().value
    if (oldestKey !== undefined) isolateTranslationMemory.delete(oldestKey)
  }
  isolateTranslationMemory.set(key, translated)
}

async function translationMemoryKey(locale: Locale, text: string, context: string): Promise<string> {
  return `memory/${TRANSLATION_MEMORY_VERSION}/${locale}/${await sha256Hex(JSON.stringify([text, context]))}.txt`
}

async function readTranslationMemoryEntry(env: Env, key: string): Promise<string | null> {
  const cached = isolateTranslationMemory.get(key)
  if (cached !== undefined) return cached
  const edgeCache = defaultCache()
  if (edgeCache) {
    try {
      const edgeHit = await edgeCache.match(memoryCacheKey(key))
      if (edgeHit) {
        const translated = await edgeHit.text()
        if (translated) {
          rememberInIsolate(key, translated)
          return translated
        }
      }
    } catch {
      // Cache API availability must not block R2 fallback.
    }
  }
  try {
    const object = await env.TRANSLATION_STORE.get(key)
    const translated = object ? await object.text() : null
    if (translated) {
      rememberInIsolate(key, translated)
      if (edgeCache) {
        await edgeCache
          .put(
            memoryCacheKey(key),
            new Response(translated, {
              headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': `public, max-age=${MEMORY_EDGE_CACHE_SECONDS}`,
              },
            }),
          )
          .catch(() => {})
      }
    }
    return translated || null
  } catch (error) {
    console.warn('Translation memory read failed', { key, error: errorMessage(error) })
    return null
  }
}

async function writeTranslationMemoryEntry(env: Env, key: string, translated: string): Promise<void> {
  if (isolateTranslationMemory.get(key) === translated) return
  rememberInIsolate(key, translated)
  try {
    await env.TRANSLATION_STORE.put(key, translated)
  } catch (error) {
    console.warn('Translation memory write failed', { key, error: errorMessage(error) })
  }
  const edgeCache = defaultCache()
  if (edgeCache) {
    await edgeCache
      .put(
        memoryCacheKey(key),
        new Response(translated, {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': `public, max-age=${MEMORY_EDGE_CACHE_SECONDS}`,
          },
        }),
      )
      .catch(() => {})
  }
}

// Unchanged English output is only remembered for segments made of protected names
// ("Capgo CLI"); an unchanged label like "Pricing" is a miss that a later refresh retries.
function isOnlyProtectedNames(source: string): boolean {
  return !/\p{L}/u.test(protectTranslationTokens(source).text.replace(STRAY_PLACEHOLDER_GLOBAL_PATTERN, ''))
}

type TranslationMissRecord = { text: string; attempts: number; lastAt: number }

function translationMissKey(memoryKey: string): string {
  return memoryKey.replace(/\.txt$/, '.miss.json')
}

function translationMissFrom(parsed: unknown): TranslationMissRecord | null {
  const value = parsed as Partial<TranslationMissRecord> | null
  if (!value || typeof value.text !== 'string' || typeof value.attempts !== 'number' || typeof value.lastAt !== 'number') return null
  return { text: value.text, attempts: value.attempts, lastAt: value.lastAt }
}

// Fallbacks are kept in page memory under this prefix, so a rebuild skips their two R2
// reads (memory entry and miss record). A kept fallback is trusted only for one retry
// interval after it was last checked against R2, so a translation recovered by another
// page, even after the last retry, still reaches this page.
function pageMissName(memoryKey: string): string {
  return `miss:${pageMemoryName(memoryKey)}`
}

type PageMissRecord = TranslationMissRecord & { checkedAt: number }

function keepPageMiss(pageMemory: PageMemory | undefined, memoryKey: string, miss: TranslationMissRecord, checkedAt = Date.now()): void {
  pageMemory?.set(pageMissName(memoryKey), JSON.stringify({ ...miss, checkedAt }))
}

function pageMemoryMiss(pageMemory: PageMemory | undefined, memoryKey: string, now = Date.now()): PageMissRecord | null {
  const stored = pageMemory?.get(pageMissName(memoryKey))
  if (stored === undefined) return null
  try {
    const parsed = JSON.parse(stored) as { checkedAt?: unknown }
    const miss = translationMissFrom(parsed)
    const checkedAt = typeof parsed.checkedAt === 'number' ? parsed.checkedAt : 0
    if (!miss || shouldRetryTranslationMiss(miss, now) || now - checkedAt >= TRANSLATION_MISS_RETRY_MS) return null
    return { ...miss, checkedAt }
  } catch {
    return null
  }
}

async function readTranslationMiss(env: Env, memoryKey: string): Promise<TranslationMissRecord | null> {
  const missStoreKey = translationMissKey(memoryKey)
  const edgeCache = defaultCache()
  if (edgeCache) {
    try {
      const edgeHit = await edgeCache.match(memoryCacheKey(missStoreKey))
      if (edgeHit) {
        const miss = translationMissFrom(parseStoredJson(await edgeHit.text()))
        if (miss && !shouldRetryTranslationMiss(miss)) return miss
      }
    } catch {
      // Fall through to R2 on cache error.
    }
  }
  try {
    const object = await env.TRANSLATION_STORE.get(missStoreKey)
    if (!object) return null
    const raw = await object.text()
    const miss = translationMissFrom(parseStoredJson(raw))
    if (miss && !shouldRetryTranslationMiss(miss) && edgeCache) {
      await edgeCache
        .put(
          memoryCacheKey(missStoreKey),
          new Response(raw, {
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': `public, max-age=${MISS_EDGE_CACHE_SECONDS}`,
            },
          }),
        )
        .catch(() => {})
    }
    return miss
  } catch (error) {
    console.warn('Translation miss read failed', { memoryKey, error: errorMessage(error) })
    return null
  }
}

async function writeTranslationMiss(env: Env, memoryKey: string, record: TranslationMissRecord): Promise<void> {
  const missStoreKey = translationMissKey(memoryKey)
  const serialized = JSON.stringify(record)
  try {
    await env.TRANSLATION_STORE.put(missStoreKey, serialized)
  } catch (error) {
    console.warn('Translation miss write failed', { memoryKey, error: errorMessage(error) })
  }
  const edgeCache = defaultCache()
  if (edgeCache) {
    if (!shouldRetryTranslationMiss(record)) {
      await edgeCache
        .put(
          memoryCacheKey(missStoreKey),
          new Response(serialized, {
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': `public, max-age=${MISS_EDGE_CACHE_SECONDS}`,
            },
          }),
        )
        .catch(() => {})
    } else {
      await edgeCache.delete(memoryCacheKey(missStoreKey)).catch(() => {})
    }
  }
}

async function deleteTranslationMiss(env: Env, memoryKey: string): Promise<void> {
  const missStoreKey = translationMissKey(memoryKey)
  try {
    await env.TRANSLATION_STORE.delete(missStoreKey)
  } catch (error) {
    console.warn('Translation miss delete failed', { memoryKey, error: errorMessage(error) })
  }
  const edgeCache = defaultCache()
  if (edgeCache) {
    await edgeCache.delete(memoryCacheKey(missStoreKey)).catch(() => {})
  }
}

function shouldRetryTranslationMiss(miss: TranslationMissRecord, now = Date.now()): boolean {
  if (miss.attempts >= TRANSLATION_MISS_MAX_ATTEMPTS) return false
  const retryInterval = TRANSLATION_MISS_RETRY_MS * 2 ** Math.max(0, miss.attempts - 1)
  return now - miss.lastAt >= retryInterval
}

async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = Array.from<R>({ length: items.length })
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const current = nextIndex
      nextIndex += 1
      results[current] = await fn(items[current], current)
    }
  })
  await Promise.all(workers)
  return results
}

type ResolvedPageSegmentEntry = {
  key: string
  text: string
  navGuard: boolean
  translated: string | null
  dueMiss: TranslationMissRecord | null
}

async function resolveUniqueSegmentsFromMemory(
  env: Env,
  locale: Locale,
  entries: Array<{ key: string; text: string; navGuard: boolean }>,
  pageMemory?: PageMemory,
  options?: { abortOnBudgetExhausted?: boolean },
): Promise<{ resolved: Map<string, string>; missing: ResolvedPageSegmentEntry[] }> {
  const resolved = new Map<string, string>()
  const missing: ResolvedPageSegmentEntry[] = []
  const remoteEntries: Array<{ key: string; text: string; navGuard: boolean }> = []

  // Phase 1: Pure in-memory lookup (0 R2 ops).
  for (const entry of entries) {
    const remembered = pageMemory?.get(pageMemoryName(entry.key))
    if (remembered !== undefined && isUsableTranslatedSegment(entry.text, remembered, locale)) {
      pageMemory?.set(pageMemoryName(entry.key), remembered)
      resolved.set(entry.key, remembered)
      continue
    }
    const pageMiss = pageMemoryMiss(pageMemory, entry.key)
    if (pageMiss && isUsableTranslatedSegment(entry.text, pageMiss.text || entry.text, locale)) {
      keepPageMiss(pageMemory, entry.key, pageMiss, pageMiss.checkedAt)
      resolved.set(entry.key, pageMiss.text || entry.text)
      continue
    }
    const isolateHit = isolateTranslationMemory.get(entry.key)
    if (isolateHit !== undefined && isUsableTranslatedSegment(entry.text, isolateHit, locale)) {
      pageMemory?.set(pageMemoryName(entry.key), isolateHit)
      resolved.set(entry.key, isolateHit)
      continue
    }
    remoteEntries.push(entry)
  }

  if (remoteEntries.length === 0) return { resolved, missing }

  const resolveRemoteEntry = async (entry: { key: string; text: string; navGuard: boolean }): Promise<ResolvedPageSegmentEntry> => {
    const stored = await readTranslationMemoryEntry(env, entry.key)
    if (stored !== null && isUsableTranslatedSegment(entry.text, stored, locale)) {
      pageMemory?.set(pageMemoryName(entry.key), stored)
      return { ...entry, translated: stored, dueMiss: null }
    }
    const miss = await readTranslationMiss(env, entry.key)
    if (miss && !shouldRetryTranslationMiss(miss) && isUsableTranslatedSegment(entry.text, miss.text || entry.text, locale)) {
      keepPageMiss(pageMemory, entry.key, miss)
      return { ...entry, translated: miss.text || entry.text, dueMiss: null }
    }
    return { ...entry, translated: null, dueMiss: miss }
  }

  // Phase 2: When the daily AI budget is already known exhausted, probe the first remote segment
  // alone (at most 2 R2 GETs) and then small bounded waves, aborting immediately on the first
  // segment that would require Workers AI. Always reads fresh R2 on cache miss so a final in-flight
  // write from another POP is never masked by a stale negative marker. Pages whose segments are
  // 100% present in R2 memory still rebuild with 0 AI calls.
  const exhausted = options?.abortOnBudgetExhausted ? await knownDailyAiBudgetExhaustion(env) : null
  if (exhausted) {
    let index = 0
    while (index < remoteEntries.length) {
      const waveSize = index === 0 ? 1 : BUDGET_EXHAUSTED_MEMORY_LOOKUP_CONCURRENCY
      const wave = remoteEntries.slice(index, index + waveSize)
      index += wave.length
      const waveResults = await Promise.all(wave.map((entry) => resolveRemoteEntry(entry)))
      for (const item of waveResults) {
        if (item.translated !== null) resolved.set(item.key, item.translated)
        else throw new TranslationBudgetExceededError(exhausted)
      }
    }
    return { resolved, missing }
  }

  const results = await mapWithConcurrency(remoteEntries, MEMORY_LOOKUP_CONCURRENCY, resolveRemoteEntry)

  for (const item of results) {
    if (item.translated !== null) resolved.set(item.key, item.translated)
    else missing.push(item)
  }

  return { resolved, missing }
}

async function translateMissingSegmentEntries(
  env: Env,
  locale: Locale,
  entries: readonly ResolvedPageSegmentEntry[],
  pagePath: string,
  pageMemory?: PageMemory,
): Promise<Map<string, string>> {
  const output = new Map<string, string>()
  if (entries.length === 0) return output

  // Check daily AI budget BEFORE writing any due-miss retry claims to R2, so a budget-exhausted
  // job never burns 2x R2 Class A PUTs (claim + immediate rollback) per due-miss segment.
  const hasDueMisses = entries.some((entry) => entry.dueMiss !== null)
  const budgetStatus = hasDueMisses ? await peekDailyAiBudgetStatus(env) : await knownDailyAiBudgetExhaustion(env)
  if (budgetStatus && !budgetStatus.allowed) {
    throw new TranslationBudgetExceededError(budgetStatus)
  }

  const claimed = new Map<string, TranslationMissRecord>()
  const claimedFrom = new Map<string, TranslationMissRecord>()
  await mapWithConcurrency(entries, MEMORY_LOOKUP_CONCURRENCY, async (entry) => {
    if (!entry.dueMiss) return
    const nextClaim: TranslationMissRecord = { text: entry.dueMiss.text, attempts: entry.dueMiss.attempts + 1, lastAt: Date.now() }
    claimed.set(entry.key, nextClaim)
    claimedFrom.set(entry.key, entry.dueMiss)
    await writeTranslationMiss(env, entry.key, nextClaim)
  })

  const notRemembered = new Set<string>()
  let translated: string[]
  try {
    translated = await translateBatch(
      env,
      LANGUAGE_NAMES[locale],
      entries.map((entry) => entry.text),
      pagePath,
      notRemembered,
    )
  } catch (error) {
    // A thrown batch (rate limit, budget exceeded, outage) made no real attempt: give the claimed retries back
    // so a later retry can try them again instead of burning an attempt and a week.
    await Promise.all([...claimedFrom].map(([key, miss]) => writeTranslationMiss(env, key, miss)))
    throw error
  }

  await mapWithConcurrency(entries, MEMORY_LOOKUP_CONCURRENCY, async (entry, index) => {
    const source = entry.text
    const text = translated[index]
    const usable = text !== undefined && isUsableTranslatedSegment(source, text, locale)
    const finalValue = usable ? text : source
    output.set(entry.key, finalValue)
    const remember = usable && !notRemembered.has(source) && (normalizedTranslationValue(text) !== normalizedTranslationValue(source) || isOnlyProtectedNames(source))
    if (remember) {
      await writeTranslationMemoryEntry(env, entry.key, text)
      pageMemory?.set(pageMemoryName(entry.key), text)
      // A recovered segment drops its miss record, so deleting the memory entry later
      // forces a real retranslation instead of serving the old fallback.
      if (claimed.has(entry.key)) await deleteTranslationMiss(env, entry.key)
    } else {
      const miss: TranslationMissRecord = {
        text: usable ? text : source,
        // A claimed retry already counted its attempt.
        attempts: claimed.get(entry.key)?.attempts ?? 1,
        lastAt: Date.now(),
      }
      await writeTranslationMiss(env, entry.key, miss)
      keepPageMiss(pageMemory, entry.key, miss)
    }
  })

  return output
}

// Translates a batch of page segments, reusing every segment already in translation memory.
// pageMemory holds the translations the stored page already used: they are read first, and
// every remembered translation this batch uses is added to it for the next stored page.
async function translateBatchWithMemory(env: Env, locale: Locale, batch: string[], pagePath = '', pageMemory?: PageMemory): Promise<string[]> {
  const contexts = resolveTranslationContexts(batch)
  const keys = await Promise.all(batch.map((text, index) => translationMemoryKey(locale, text, contexts[index] ?? '')))
  const uniqueByKey = new Map<string, { key: string; text: string; navGuard: boolean }>()
  for (let index = 0; index < batch.length; index += 1) {
    if (!uniqueByKey.has(keys[index])) {
      uniqueByKey.set(keys[index], { key: keys[index], text: batch[index], navGuard: false })
    }
  }
  const { resolved, missing } = await resolveUniqueSegmentsFromMemory(env, locale, [...uniqueByKey.values()], pageMemory)
  if (missing.length > 0) {
    const newlyTranslated = await translateMissingSegmentEntries(env, locale, missing, pagePath, pageMemory)
    for (const [key, value] of newlyTranslated) resolved.set(key, value)
  }
  return keys.map((key, index) => resolved.get(key) ?? batch[index])
}

async function translateBatch(env: Env, targetLanguage: string, batch: string[], pagePath = '', notRemembered?: Set<string>): Promise<string[]> {
  try {
    return await translateBatchWithJsonMode(env, targetLanguage, batch, pagePath, notRemembered)
  } catch (error) {
    if (isRateLimitError(error) || isBudgetExceededError(error)) throw error
    const message = errorMessage(error)
    console.warn('Translation batch JSON failed; falling back to single-text translation', {
      targetLanguage,
      batchSize: batch.length,
      error: message,
    })
  }

  // Single-text mode skips the review pass: with a reviewer configured these are unreviewed
  // drafts, served now but not remembered so a later refresh runs the full pipeline.
  if (env.TRANSLATION_REVIEW_MODEL?.trim()) for (const text of batch) notRemembered?.add(text)
  return await translateBatchIndividually(env, targetLanguage, batch, pagePath, notRemembered)
}

function buildSingleTextMessages(
  targetLanguage: string,
  protectedText: string,
  pagePath: string,
  context: string | undefined,
  hints: { retryUnexpectedScript: boolean; retryWordCount: boolean },
): AiMessage[] {
  return [
    {
      role: 'system',
      content: [
        'You translate one Capgo website string for the target locale.',
        translationBriefSystemHint(targetLanguage),
        'Translate naturally for the user cultural context; adapt idioms, grammar, tone, and phrasing instead of translating word for word.',
        translationContextSystemHint(),
        translationGrammarSystemHint(),
        translationLengthSystemHint(),
        'Preserve brand names, product names, developer terms, URLs, code identifiers, file paths, package names, language codes, numbers, punctuation, and whitespace meaning.',
        `Do not translate or transliterate literal tokens such as ${[...PROTECTED_TRANSLATION_TOKENS, ...CASE_SENSITIVE_PROTECTED_TRANSLATION_TOKENS].join(', ')}, package names, command names, and framework names.`,
        'Source text may include placeholders like __CAPGO_KEEP_0__. Copy every placeholder exactly as written; placeholders are restored after translation.',
        translationStyleGuide(targetLanguage),
        'Return only the translated text. Do not return JSON, Markdown, labels, explanations, quotes around the whole answer, or extra lines.',
        hints.retryUnexpectedScript
          ? `Your previous translation mixed in characters from another script/language. Write strictly in ${targetLanguage} (plus kept English developer terms and placeholders) with zero stray Chinese, Japanese, Korean, or Cyrillic characters from other languages.`
          : '',
        hints.retryWordCount
          ? 'Your previous translation used too many or too few words for this short UI string. Shorten or tighten the wording while keeping the same meaning.'
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    },
    {
      role: 'user',
      content: JSON.stringify({
        targetLanguage,
        pagePath: pagePath || undefined,
        text: protectedText,
        context: context || undefined,
      }),
    },
  ]
}

function evaluateSingleTextCandidate(
  text: string,
  translated: string | null,
  targetLanguage: string,
  protectedText: ReturnType<typeof protectTranslationTokens>,
  wordCountCandidates: string[],
  options: { enforceWordCount: boolean; attempt: number; maxAttempts: number },
): { accepted?: string; error?: Error; unexpectedScript?: boolean } {
  if (!translated) return { error: new Error(`Translation model returned empty text for ${targetLanguage}`) }
  const restored = polishTranslatedText(targetLanguage, protectedText.restore(translated))
  if (hasUnexpectedScript(text, restored, targetLanguage)) {
    return { error: new Error(`Translation contained unexpected script for ${targetLanguage}`), unexpectedScript: true }
  }
  if (translationCharacterLengthViolation(text, restored, targetLanguage)) {
    return { error: new Error(`Translation length out of bounds for ${targetLanguage}: ${restored.length} chars vs source ${text.length}`) }
  }
  if (rememberWordCountCandidate(wordCountCandidates, text, restored, targetLanguage)) {
    return { accepted: restored }
  }
  const sourceWords = translationWordCount(text)
  const translatedWords = translationWordCount(restored)
  if (options.enforceWordCount && options.attempt < options.maxAttempts) {
    console.warn('Word count out of bounds; retrying translation', {
      targetLanguage,
      attempt: options.attempt,
      maxAttempts: options.maxAttempts,
      sourceWords,
      translatedWords,
      sourcePreview: aiPayloadPreview(text),
      outputPreview: aiPayloadPreview(restored),
    })
  }
  return { error: new Error(`Translation word count out of bounds for ${targetLanguage}: ${translatedWords} words vs source ${sourceWords}`) }
}

function singleTextFallbackReason(errorText: string, rejectedForUnexpectedScript: boolean): string | null {
  if (errorText.startsWith('Translation dropped protected token: ')) return 'protected token drop'
  if (rejectedForUnexpectedScript || errorText.startsWith('Translation contained unexpected script')) return 'unexpected script leak'
  if (errorText.includes('length out of bounds')) return 'length bound violation'
  return null
}

function resolveSingleTextFallback(
  text: string,
  targetLanguage: string,
  lastError: Error | null,
  rejectedForUnexpectedScript: boolean,
  enforceWordCount: boolean,
  wordCountCandidates: string[],
  notRemembered?: Set<string>,
): string {
  if (enforceWordCount && wordCountCandidates.length > 0) {
    const shortest = pickShortestWordCountCandidate(text, wordCountCandidates)
    console.warn('Word count out of bounds after retries; using shortest candidate', {
      targetLanguage,
      sourceWords: translationWordCount(text),
      candidateCount: wordCountCandidates.length,
      selectedWords: translationWordCount(shortest),
      sourcePreview: aiPayloadPreview(text),
      selectedPreview: aiPayloadPreview(shortest),
    })
    return shortest
  }

  const errorText = lastError?.message ?? ''
  const fallbackReason = singleTextFallbackReason(errorText, rejectedForUnexpectedScript)

  if (fallbackReason) {
    console.warn(`Single-text translation kept source after ${fallbackReason}`, {
      targetLanguage,
      error: errorText || `Translation failed: ${fallbackReason}`,
      sourcePreview: aiPayloadPreview(text),
    })
    notRemembered?.add(text)
    return text
  }

  throw new Error(`Single-text translation failed for ${targetLanguage}: ${errorText || 'unknown error'}`)
}

type SingleTextAttemptParams = {
  model: string
  targetLanguage: string
  text: string
  pagePath: string
  protectedText: ReturnType<typeof protectTranslationTokens>
  context: string | undefined
  wordCountCandidates: string[]
  enforceWordCount: boolean
  retryWordCount: boolean
  retryUnexpectedScript: boolean
  attempt: number
  maxAttempts: number
}

async function runSingleTextAttempt(env: Env, params: SingleTextAttemptParams): Promise<{ accepted?: string; error: Error; unexpectedScript?: boolean; payload: unknown }> {
  let payload: unknown = ''
  try {
    const maxTokens = Math.min(2048, Math.max(256, params.text.length * 3 + 128))
    const messages = buildSingleTextMessages(params.targetLanguage, params.protectedText.text, params.pagePath, params.context, {
      retryUnexpectedScript: params.retryUnexpectedScript,
      retryWordCount: params.retryWordCount,
    })
    await consumeDailyAiBudget(env, estimateAiCallTokens(messages, maxTokens))
    const result = await env.AI.run(params.model, {
      ...aiRequestOptions(params.model),
      temperature: 0,
      max_tokens: maxTokens,
      messages,
    })
    payload = extractAiPayload(result)
    const outcome = evaluateSingleTextCandidate(params.text, plainTranslationFromUnknown(payload), params.targetLanguage, params.protectedText, params.wordCountCandidates, {
      enforceWordCount: params.enforceWordCount,
      attempt: params.attempt,
      maxAttempts: params.maxAttempts,
    })
    return {
      accepted: outcome.accepted,
      error: outcome.error ?? new Error(`Translation model returned empty text for ${params.targetLanguage}`),
      unexpectedScript: outcome.unexpectedScript,
      payload,
    }
  } catch (error) {
    if (isRateLimitError(error) || isBudgetExceededError(error)) throw error
    return { error: error instanceof Error ? error : new Error(errorMessage(error)), payload }
  }
}

async function translateSingleText(
  env: Env,
  targetLanguage: string,
  text: string,
  pagePath = '',
  seedCandidate?: string,
  notRemembered?: Set<string>,
  retryUnexpectedScript = false,
): Promise<string> {
  const model = env.TRANSLATION_MODEL || DEFAULT_MODEL
  let lastError: Error | null = null
  let rejectedForUnexpectedScript = retryUnexpectedScript
  const protectedText = protectTranslationTokens(text)
  const context = resolveTranslationContexts([text])[0]
  const enforceWordCount = shouldEnforceTranslationWordCount(text)
  const maxAttempts = enforceWordCount ? TRANSLATION_WORD_COUNT_ATTEMPTS : TRANSLATION_SINGLE_TEXT_ATTEMPTS
  const wordCountCandidates: string[] = []

  if (
    seedCandidate &&
    normalizedTranslationValue(seedCandidate) !== normalizedTranslationValue(text) &&
    rememberWordCountCandidate(wordCountCandidates, text, seedCandidate, targetLanguage)
  ) {
    return seedCandidate
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const retryWordCount = enforceWordCount && (Boolean(seedCandidate) || (attempt > 1 && Boolean(lastError?.message.startsWith('Translation word count'))))
    const outcome = await runSingleTextAttempt(env, {
      model,
      targetLanguage,
      text,
      pagePath,
      protectedText,
      context,
      wordCountCandidates,
      enforceWordCount,
      retryWordCount,
      retryUnexpectedScript: rejectedForUnexpectedScript,
      attempt,
      maxAttempts,
    })
    if (outcome.accepted !== undefined) return outcome.accepted
    if (outcome.unexpectedScript) rejectedForUnexpectedScript = true
    lastError = outcome.error

    console.warn('Single-text translation response rejected', {
      targetLanguage,
      attempt,
      maxAttempts,
      error: lastError.message,
      outputPreview: aiPayloadPreview(outcome.payload),
    })
  }

  return resolveSingleTextFallback(text, targetLanguage, lastError, rejectedForUnexpectedScript, enforceWordCount, wordCountCandidates, notRemembered)
}

async function translateBatchIndividually(env: Env, targetLanguage: string, batch: string[], pagePath = '', notRemembered?: Set<string>): Promise<string[]> {
  const translated: string[] = []
  for (const text of batch) {
    translated.push(await translateSingleText(env, targetLanguage, text, pagePath, undefined, notRemembered))
  }
  return translated
}

function logPathnameFromUrl(value: string): string {
  try {
    return new URL(value).pathname
  } catch {
    return ''
  }
}

function renderTranslatedHtml(parts: HtmlPart[], segments: Segment[], translations: string[]): string {
  return parts
    .map((part) => {
      if (typeof part === 'string') return part

      const segment = segments[part.segmentIndex]
      const rawTranslated = translations[part.segmentIndex]
      if (typeof rawTranslated !== 'string') throw new Error(`Missing translation for segment ${part.segmentIndex}`)
      const translated = normalizedTranslationValue(rawTranslated) ? rawTranslated : segment.text
      if (segment.mode === 'attribute') {
        return `${segment.leading}${escapeHtmlAttribute(decodeHtmlEntities(translated), segment.quote)}${segment.trailing}`
      }
      return `${segment.leading}${escapeHtmlText(decodeHtmlEntities(translated))}${segment.trailing}`
    })
    .join('')
}

function isStringArrayArray(value: unknown): value is string[][] {
  return Array.isArray(value) && value.every((item) => Array.isArray(item) && item.every((nestedItem) => typeof nestedItem === 'string'))
}

function isStringPairArray(value: unknown): value is [string, string][] {
  return Array.isArray(value) && value.every((item) => Array.isArray(item) && item.length === 2 && typeof item[0] === 'string' && typeof item[1] === 'string')
}

function parseStoredJson(value: string): Record<string, unknown> | null {
  try {
    return recordOf(JSON.parse(value))
  } catch {
    return null
  }
}

function partialTranslationStateFrom(value: unknown, locale: Locale, sourceHash: string): PartialTranslationState | null {
  const record = recordOf(value)
  if (!record) return null
  if (record.cacheVersion !== TRANSLATION_CACHE_VERSION || record.locale !== locale || record.sourceHash !== sourceHash) return null
  if (typeof record.updatedAt !== 'number' || Date.now() - record.updatedAt > CACHE_KEEP_SECONDS * 1000) return null
  const translatedBatches = isStringArrayArray(record.translatedBatches) ? record.translatedBatches : []
  const batchCount = typeof record.batchCount === 'number' ? record.batchCount : translatedBatches.length
  return {
    cacheVersion: TRANSLATION_CACHE_VERSION,
    locale,
    sourceHash,
    batchCount,
    translatedBatches,
    updatedAt: record.updatedAt,
    memory: isStringRecord(record.memory) ? record.memory : undefined,
  }
}

function storedTranslatedResponseFrom(value: unknown, locale: Locale): StoredTranslatedResponse | null {
  const record = recordOf(value)
  if (!record) return null
  if (record.cacheVersion !== TRANSLATION_CACHE_VERSION || record.locale !== locale) return null
  if (typeof record.translatedAt !== 'number' || typeof record.status !== 'number' || typeof record.statusText !== 'string') return null
  if (!isStringPairArray(record.headers) || typeof record.body !== 'string') return null
  const bodyEncoding = record.bodyEncoding === 'base64' ? 'base64' : 'text'
  return {
    cacheVersion: TRANSLATION_CACHE_VERSION,
    locale,
    sourceHash: typeof record.sourceHash === 'string' ? record.sourceHash : undefined,
    translatedAt: record.translatedAt,
    status: record.status,
    statusText: record.statusText,
    headers: record.headers,
    bodyEncoding,
    body: record.body,
    memory: isStringRecord(record.memory) ? record.memory : undefined,
  }
}

function isStringRecord(value: unknown): value is Record<string, string> {
  const record = recordOf(value)
  return !!record && Object.values(record).every((item) => typeof item === 'string')
}

// Page memory is keyed by the memory entry name without its store prefix. It keeps the
// memory version, locale and source text hash, so a version bump or edited text never matches.
function pageMemoryName(memoryKey: string): string {
  return memoryKey.replace(/^memory\//, '')
}

type PageMemory = { get(name: string): string | undefined; set(name: string, value: string): unknown }

const storedPageMemory = new WeakMap<Response, Record<string, string>>()

function storedPageMemoryOf(response: Response | null): Map<string, string> {
  return new Map(Object.entries((response && storedPageMemory.get(response)) || {}))
}

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  }
  return btoa(binary)
}

function base64ToBytes(value: string): ArrayBuffer {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes.buffer
}

function isTextLikeContentType(value: string | null): boolean {
  const contentType = value?.toLowerCase() ?? ''
  if (contentType.startsWith('text/')) return true
  if (contentType.includes('charset=')) return true
  if (contentType.includes('+json') || contentType.includes('+xml')) return true
  return (
    contentType.includes('application/json') ||
    contentType.includes('application/javascript') ||
    contentType.includes('application/ld+json') ||
    contentType.includes('application/xml') ||
    contentType.includes('application/xhtml+xml') ||
    contentType.includes('image/svg+xml')
  )
}

async function readPartialTranslationState(env: Env, requestUrl: URL, locale: Locale, sourceHash: string): Promise<PartialTranslationState | null> {
  const key = await translationStoreKey('state', requestUrl, locale)
  const object = await env.TRANSLATION_STORE.get(key)
  if (!object) return null
  return partialTranslationStateFrom(parseStoredJson(await object.text()), locale, sourceHash)
}

async function writePartialTranslationState(env: Env, requestUrl: URL, locale: Locale, state: PartialTranslationState): Promise<void> {
  const key = await translationStoreKey('state', requestUrl, locale)
  await env.TRANSLATION_STORE.put(key, JSON.stringify(state))
}

async function deletePartialTranslationState(env: Env, requestUrl: URL, locale: Locale): Promise<void> {
  const key = await translationStoreKey('state', requestUrl, locale)
  await env.TRANSLATION_STORE.delete(key)
}

async function deletePartialTranslationStateSafely(env: Env, requestUrl: URL, locale: Locale): Promise<void> {
  try {
    await deletePartialTranslationState(env, requestUrl, locale)
  } catch (error) {
    console.error('Failed to delete partial translation state', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
  }
}

async function readStoredTranslatedResponse(env: Env, requestUrl: URL, locale: Locale): Promise<Response | null> {
  const key = await translationStoreKey('pages', requestUrl, locale)
  const object = await env.TRANSLATION_STORE.get(key)
  if (!object) return null

  return translatedResponseFromObject(object, locale)
}

async function translatedResponseFromObject(object: R2ObjectBody, locale: Locale): Promise<Response | null> {
  const stored = storedTranslatedResponseFrom(parseStoredJson(await object.text()), locale)
  if (!stored) return null

  const headers = new Headers(stored.headers)
  headers.set('X-Capgo-Translated-At', stored.translatedAt.toString())
  if (stored.sourceHash) headers.set(TRANSLATION_SOURCE_HASH_HEADER, stored.sourceHash)
  headers.delete('Content-Length')
  const body = stored.bodyEncoding === 'base64' ? base64ToBytes(stored.body) : stored.body
  const response = new Response(body, {
    status: stored.status,
    statusText: stored.statusText,
    headers,
  })
  if (stored.memory) storedPageMemory.set(response, stored.memory)
  return response
}

async function readStoredTranslatedResponseSafely(env: Env, requestUrl: URL, locale: Locale): Promise<Response | null> {
  try {
    return await readStoredTranslatedResponse(env, requestUrl, locale)
  } catch (error) {
    console.error('Failed to read translated page from R2', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
    return null
  }
}

async function writeStoredTranslatedResponse(
  env: Env,
  requestUrl: URL,
  locale: Locale,
  response: Response,
  options?: CacheTranslatedResponseOptions,
): Promise<StoredTranslatedResponse | null> {
  const key = await translationStoreKey('pages', requestUrl, locale)
  const headers: [string, string][] = []
  response.headers.forEach((value, name) => {
    // Shared record: never replay a visitor's cookie to other visitors.
    const lower = name.toLowerCase()
    if (lower !== 'content-length' && lower !== 'set-cookie') headers.push([name, value])
  })
  const sourceHash = readTranslationSourceHash(response)
  const stored: StoredTranslatedResponse = {
    cacheVersion: TRANSLATION_CACHE_VERSION,
    locale,
    sourceHash: sourceHash ?? undefined,
    translatedAt: readTranslatedAt(response) || Date.now(),
    status: response.status,
    statusText: response.statusText,
    headers,
    bodyEncoding: isTextLikeContentType(response.headers.get('Content-Type')) ? 'text' : 'base64',
    body: '',
    memory: options?.pageMemory?.size ? Object.fromEntries(options.pageMemory) : undefined,
  }
  stored.body = stored.bodyEncoding === 'text' ? await response.text() : bytesToBase64(await response.arrayBuffer())
  const result = await env.TRANSLATION_STORE.put(key, JSON.stringify(stored), options?.onlyIf ? { onlyIf: options.onlyIf } : undefined)
  return result === null ? null : stored
}

function withEdgeCacheTtl(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', `public, max-age=${EDGE_CACHE_SECONDS}`)
  headers.delete('Set-Cookie')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

async function syncTranslationReadinessManifest(
  env: Env,
  requestUrl: URL,
  locale: Locale,
  ready: boolean,
  options?: { invalidateEdgeCache?: boolean; createIfMissing?: boolean },
): Promise<boolean> {
  const invalidateEdgeCache = options?.invalidateEdgeCache ?? false
  const localizedCanonical = translationUrl(requestUrl, locale)
  if (canonicalTranslationStoreUrl(requestUrl, locale) !== localizedCanonical.toString()) {
    if (invalidateEdgeCache) {
      invalidateIsolateTranslationReadiness(env.TRANSLATION_STORE, requestUrl)
      await caches.default.delete(translationReadinessCacheKey(requestUrl)).catch(() => {})
    }
    return false
  }
  const manifestChanged = await updateTranslationReadinessManifest(env.TRANSLATION_STORE, requestUrl, locale, ready, {
    createIfMissing: options?.createIfMissing,
  })
  if (invalidateEdgeCache || manifestChanged) {
    invalidateIsolateTranslationReadiness(env.TRANSLATION_STORE, requestUrl)
    await caches.default.delete(translationReadinessCacheKey(requestUrl)).catch(() => {})
  }
  return manifestChanged
}

async function isReadyTranslatedResponse(response: Response, requestUrl: URL, locale: Locale): Promise<boolean> {
  if (response.status !== 200 || !isHtmlResponse(response)) return false
  const headers: [string, string][] = []
  response.headers.forEach((value, name) => headers.push([name, value]))
  return isReadyTranslation(
    {
      cacheVersion: TRANSLATION_CACHE_VERSION,
      locale,
      status: response.status,
      bodyEncoding: 'text',
      headers,
      body: await response.text(),
    },
    translationUrl(requestUrl, locale),
    locale,
  )
}

async function reconcileResponseReadinessManifest(env: Env, requestUrl: URL, locale: Locale, response: Response): Promise<void> {
  if (canonicalTranslationStoreUrl(requestUrl, locale) !== translationUrl(requestUrl, locale).toString()) return
  const ready = await isReadyTranslatedResponse(response, requestUrl, locale)
  await syncTranslationReadinessManifest(env, requestUrl, locale, ready)
}

type CacheTranslatedResponseOptions = TranslationStorePutOptions & {
  pageMemory?: Map<string, string>
  hadExistingPage?: boolean
  requireManifestSync?: boolean
}

async function cacheTranslatedResponse(env: Env, requestUrl: URL, locale: Locale, cacheKey: Request, response: Response, options?: CacheTranslatedResponseOptions): Promise<void> {
  const hadExistingPage = options?.hadExistingPage ?? true
  const requireManifestSync = options?.requireManifestSync ?? true
  const stored = await writeStoredTranslatedResponse(env, requestUrl, locale, response.clone(), options)
  // A concurrent publication won the conditional write. Leave its edge copy and readiness intact.
  if (!stored) return
  await caches.default.put(cacheKey, withEdgeCacheTtl(response))
  await caches.default.delete(pageR2MissKeyFor(requestUrl, locale)).catch(() => {})
  const ready = isReadyTranslation(stored, translationUrl(requestUrl, locale), locale)
  if (requireManifestSync) {
    await syncTranslationReadinessManifest(env, requestUrl, locale, ready, { invalidateEdgeCache: !hadExistingPage })
    return
  }
  try {
    await syncTranslationReadinessManifest(env, requestUrl, locale, ready, { invalidateEdgeCache: !hadExistingPage })
  } catch (error) {
    console.error('Failed to update translation readiness manifest', { pathname: requestUrl.pathname, locale, ready, error: errorMessage(error) })
  }
}

async function repopulateTranslatedPageCacheSafely(cacheKey: Request, response: Response, requestUrl: URL, locale: Locale): Promise<void> {
  try {
    await caches.default.put(cacheKey, withEdgeCacheTtl(response))
  } catch (error) {
    console.error('Failed to repopulate translated page cache from R2', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
  }
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((item) => item.toString(16).padStart(2, '0')).join('')
}

async function translationSourceHash(locale: Locale, sourceHtml: string): Promise<string> {
  return await sha256Hex(`${TRANSLATION_CACHE_VERSION}:${TRANSLATION_RENDER_VERSION}:${locale}:${sourceHtml}`)
}

function setLinkRel(html: string, rel: string, tag: string): string {
  const replaced = replaceFirstTagByAttribute(html, 'link', 'rel', rel, tag)
  if (replaced) return replaced
  return insertBeforeClosingTag(html, 'head', tag)
}

function setMetaContent(html: string, keyName: 'name' | 'property', keyValue: string, content: string): string {
  let cursor = 0

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    if (tagNameOf(nextTag.tag) === 'meta' && readAttributeValue(nextTag.tag, keyName)?.toLowerCase() === keyValue.toLowerCase()) {
      const updatedTag = replaceTagAttributeValue(nextTag.tag, 'content', content)
      if (!updatedTag) return html
      return `${html.slice(0, nextTag.index)}${updatedTag}${html.slice(nextTag.end)}`
    }

    cursor = nextTag.end
  }

  return html
}

// Cuts at the last full sentence that still leaves a useful snippet, otherwise at a word boundary,
// so search results never show a description chopped in the middle of a word.
function truncateSeoDescription(value: string): string {
  if (value.length <= SEO_DESCRIPTION_MAX_LENGTH) return value
  const head = value.substring(0, SEO_DESCRIPTION_MAX_LENGTH)
  const sentenceEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'))
  if (sentenceEnd >= SEO_DESCRIPTION_MIN_LENGTH - 1) return head.substring(0, sentenceEnd + 1)
  const room = head.substring(0, SEO_DESCRIPTION_MAX_LENGTH - 3)
  const wordEnd = room.lastIndexOf(' ')
  const cut = wordEnd >= SEO_DESCRIPTION_MIN_LENGTH ? room.substring(0, wordEnd) : room
  return cut.replace(/[\s,;:–—-]+$/, '') + '...'
}

function buildSeoMetaDescription(content: string, _locale: Locale): string {
  // A minimum character count is not a search requirement. Padding adds unrelated
  // copy and is especially harmful to naturally concise CJK descriptions.
  return truncateSeoDescription(content.replaceAll(/\s+/g, ' ').trim())
}

function expandShortMetaDescriptions(html: string, locale: Locale): string {
  let rewritten = ''
  let cursor = 0

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    rewritten += html.slice(cursor, nextTag.index)
    let tag = nextTag.tag

    if (tagNameOf(tag) === 'meta') {
      const metaKey = getMetaKey(tag)
      const content = readAttributeValue(tag, 'content')
      if (metaKey && SEO_DESCRIPTION_META_KEYS.has(metaKey) && content) {
        // The attribute is read escaped and written back escaped, so measure and rebuild the plain text.
        const plainContent = decodeHtmlEntities(content)
        const expanded = buildSeoMetaDescription(plainContent, locale)
        if (expanded !== plainContent) tag = replaceTagAttributeValue(tag, 'content', expanded) ?? tag
      }
    }

    rewritten += tag
    cursor = nextTag.end
  }

  return rewritten + html.slice(cursor)
}

function alternateLinks(requestUrl: URL, basePath: string): string {
  const links = ALL_LOCALES.map((locale) => {
    const href = localizedAbsoluteUrl(requestUrl, locale, basePath)
    return `<link rel="alternate" hreflang="${locale}" href="${escapeHtmlAttribute(href)}" />`
  })
  const xDefault = localizedAbsoluteUrl(requestUrl, DEFAULT_LOCALE, basePath)
  links.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttribute(xDefault)}" />`)
  return links.join('\n')
}

function localizeUrlAttributes(html: string, locale: Locale, basePath: string, requestUrl: URL): string {
  let rewritten = ''
  let cursor = 0

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    rewritten += html.slice(cursor, nextTag.index)
    rewritten += localizeTagUrlAttributes(nextTag.tag, locale, basePath, requestUrl)
    cursor = nextTag.end
  }

  return `${rewritten}${html.slice(cursor)}`
}

function findOpeningTag(html: string, tagName: string): { index: number; end: number; tag: string } | null {
  return findNamedTag(html, 0, `<${tagName}`)
}

function updateHtmlLangAttribute(html: string, lang: string): string {
  const htmlTag = findOpeningTag(html, 'html')
  if (!htmlTag) return html

  const langAttribute = collectQuotedAttributes(htmlTag.tag).find((attribute) => attribute.name.toLowerCase() === 'lang')
  let updatedTag = htmlTag.tag

  if (langAttribute) {
    updatedTag = `${htmlTag.tag.slice(0, langAttribute.valueStart)}${lang}${htmlTag.tag.slice(langAttribute.valueEnd)}`
  } else {
    const insertIndex = htmlTag.tag.endsWith('/>') ? htmlTag.tag.length - 2 : htmlTag.tag.length - 1
    updatedTag = `${htmlTag.tag.slice(0, insertIndex)} lang="${lang}"${htmlTag.tag.slice(insertIndex)}`
  }

  return `${html.slice(0, htmlTag.index)}${updatedTag}${html.slice(htmlTag.end)}`
}

function updateHtmlLang(html: string, locale: Locale): string {
  return updateHtmlLangAttribute(html, locale)
}

function replaceTagAttributeValue(tag: string, attrName: string, value: string): string | null {
  const normalizedAttr = attrName.toLowerCase()
  const attribute = collectQuotedAttributes(tag).find((item) => item.name.toLowerCase() === normalizedAttr)
  if (!attribute) return null
  return `${tag.slice(0, attribute.valueStart)}${escapeHtmlAttribute(value, attribute.quote)}${tag.slice(attribute.valueEnd)}`
}

function languageSelectorHref(basePath: string, targetLocale: string, requestUrl: URL): string {
  return `${localizedPath(basePath, targetLocale)}${languageLinkSearch(requestUrl)}`
}

function localizeTagUrlAttributes(tag: string, locale: Locale, basePath: string, requestUrl: URL): string {
  let rewritten = ''
  let lastIndex = 0
  let changed = false
  const tagName = tagNameOf(tag)
  const targetLanguageLocale = languageSelectorTargetLocale(tag)
  const isAlternateLink = tagName === 'link' && (readAttributeValue(tag, 'rel') || '').toLowerCase().split(/\s+/).includes('alternate')

  for (const attribute of collectQuotedAttributes(tag)) {
    const name = attribute.name.toLowerCase()
    if (name !== 'href' && name !== 'action') continue
    if (name === 'href' && isAlternateLink) continue

    const decodedValue = decodeHtmlEntities(attribute.value)
    const localized =
      name === 'href' && targetLanguageLocale ? languageSelectorHref(basePath, targetLanguageLocale, requestUrl) : localizeHref(decodedValue, locale, requestUrl)
    if (localized === decodedValue) continue

    rewritten += tag.slice(lastIndex, attribute.valueStart)
    rewritten += escapeHtmlAttribute(localized, attribute.quote)
    lastIndex = attribute.valueEnd
    changed = true
  }

  if (!changed) return tag
  return `${rewritten}${tag.slice(lastIndex)}`
}

function replaceFirstTagByAttribute(html: string, tagName: string, attrName: string, attrValue: string, replacement: string): string | null {
  let cursor = 0
  const normalizedValue = attrValue.toLowerCase()

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    if (tagNameOf(nextTag.tag) === tagName && readAttributeValue(nextTag.tag, attrName)?.toLowerCase() === normalizedValue) {
      return `${html.slice(0, nextTag.index)}${replacement}${html.slice(nextTag.end)}`
    }

    cursor = nextTag.end
  }

  return null
}

function removeTagsByAttribute(html: string, tagName: string, attrName: string, attrValue: string): string {
  let rewritten = ''
  let cursor = 0
  const normalizedValue = attrValue.toLowerCase()

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    rewritten += html.slice(cursor, nextTag.index)
    if (tagNameOf(nextTag.tag) === tagName && readAttributeValue(nextTag.tag, attrName)?.toLowerCase() === normalizedValue) {
      cursor = nextTag.end
      while (cursor < html.length && isWhitespace(html[cursor])) cursor += 1
      continue
    }

    rewritten += nextTag.tag
    cursor = nextTag.end
  }

  return `${rewritten}${html.slice(cursor)}`
}

function removeHreflangAlternateLinks(html: string): string {
  let rewritten = ''
  let cursor = 0

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    rewritten += html.slice(cursor, nextTag.index)
    if (tagNameOf(nextTag.tag) === 'link' && readAttributeValue(nextTag.tag, 'rel')?.toLowerCase() === 'alternate' && readAttributeValue(nextTag.tag, 'hreflang') !== null) {
      cursor = nextTag.end
      while (cursor < html.length && isWhitespace(html[cursor])) cursor += 1
      continue
    }

    rewritten += nextTag.tag
    cursor = nextTag.end
  }

  return `${rewritten}${html.slice(cursor)}`
}

function insertAfterFirstTagByAttribute(html: string, tagName: string, attrName: string, attrValue: string, insertion: string): string {
  let cursor = 0
  const normalizedValue = attrValue.toLowerCase()

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    if (tagNameOf(nextTag.tag) === tagName && readAttributeValue(nextTag.tag, attrName)?.toLowerCase() === normalizedValue) {
      return `${html.slice(0, nextTag.end)}\n${insertion}${html.slice(nextTag.end)}`
    }

    cursor = nextTag.end
  }

  return html
}

function insertBeforeClosingTag(html: string, tagName: string, insertion: string): string {
  const closingTag = `</${tagName.toLowerCase()}>`
  const index = html.toLowerCase().lastIndexOf(closingTag)
  if (index === -1) return `${html}\n${insertion}`
  return `${html.slice(0, index)}${insertion}\n${html.slice(index)}`
}

function replaceElementContentById(html: string, tagName: string, id: string, content: string): string {
  let cursor = 0
  const closingTag = `</${tagName.toLowerCase()}>`
  const lowerHtml = html.toLowerCase()

  while (cursor < html.length) {
    const nextTag = findNextHtmlTag(html, cursor)
    if (!nextTag) break

    if (tagNameOf(nextTag.tag) === tagName && !isClosingTag(nextTag.tag) && readAttributeValue(nextTag.tag, 'id') === id) {
      const closeIndex = lowerHtml.indexOf(closingTag, nextTag.end)
      if (closeIndex === -1) return html
      return `${html.slice(0, nextTag.end)}${content}${html.slice(closeIndex)}`
    }

    cursor = nextTag.end
  }

  return html
}

function updateFooterLanguageButton(html: string, locale: Locale): string {
  const flag = LANGUAGE_FLAG_ENTITIES[locale] || LANGUAGE_FLAG_ENTITIES[DEFAULT_LOCALE]
  return replaceElementContentById(
    html,
    'button',
    'language-dropdown-button',
    `
            <span class="mr-2">${flag}</span>
            ${locale.toUpperCase()}
            <span class="ml-1">&#9662;</span>
          `,
  )
}

function languageSelectorHashScript(): string {
  return `<script id="capgo-edge-language-selector-hash">
(() => {
  if (!window.location.hash) return;

  document.querySelectorAll('a[id^="language_"][href], a[data-language][href]').forEach((item) => {
    const href = item.getAttribute('href');
    if (!href || href.startsWith('http:') || href.startsWith('https:') || href.startsWith('//')) return;

    const url = new URL(href, window.location.origin);
    url.hash = window.location.hash;
    item.setAttribute('href', url.pathname + url.search + url.hash);
  });
})();
</script>`
}

function rewriteMetadataForEnglishCanonical(html: string, requestUrl: URL): string {
  const basePath = stripLocalePrefix(requestUrl.pathname)
  const englishUrl = localizedAbsoluteUrl(requestUrl, DEFAULT_LOCALE, basePath)
  let rewritten = updateHtmlLangAttribute(html, DEFAULT_LOCALE)

  rewritten = removeHreflangAlternateLinks(rewritten)
  rewritten = setLinkRel(rewritten, 'canonical', `<link rel="canonical" href="${escapeHtmlAttribute(englishUrl)}" />`)
  rewritten = setMetaContent(rewritten, 'property', 'og:url', englishUrl)
  rewritten = setMetaContent(rewritten, 'property', 'twitter:url', englishUrl)
  rewritten = setMetaContent(rewritten, 'name', 'twitter:url', englishUrl)

  return rewritten
}

type LocalizedHtmlOptions = { preserveDocumentLanguage?: boolean; isErrorPage?: boolean; structuredDataLabels?: ReadonlyMap<string, string> }

function normalizeStructuredDataLabel(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/**
 * Maps each English text on the page to its translation, so JSON-LD labels can reuse the visible wording.
 * Keys and values are entity-decoded with whitespace collapsed, the way a browser shows the text.
 * A real translation replaces an earlier entry that fell back to English. Otherwise visible text wins
 * over attribute text, and the first occurrence wins when a label is translated twice.
 */
function collectStructuredDataLabels(segments: Segment[], translations: string[]): Map<string, string> {
  const labels = new Map<string, string>()
  for (const mode of ['text', 'attribute'] as const) {
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index]
      const translated = translations[index]
      if (segment.mode !== mode || typeof translated !== 'string') continue
      const source = normalizeStructuredDataLabel(decodeHtmlEntities(segment.text))
      const target = normalizeStructuredDataLabel(decodeHtmlEntities(translated))
      if (!source || !target) continue
      const existing = labels.get(source)
      if (existing === undefined || (existing === source && target !== source)) labels.set(source, target)
    }
  }
  return labels
}

const STRUCTURED_DATA_TEXT_KEYS = new Set(['name', 'headline', 'description', 'text'])
const STRUCTURED_DATA_URL_KEYS = new Set(['url', '@id', 'item'])
// Entities that describe the whole site: their URL and @id are the same on every page and in every language.
const STRUCTURED_DATA_SITE_TYPES = new Set(['Organization', 'WebSite', 'Person'])
const STRUCTURED_DATA_SITE_ID_HASHES = new Set(['#organization', '#website'])

function collectStructuredDataTexts(html: string): string[] {
  const texts: string[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    const record = node as Record<string, unknown>
    const types = Array.isArray(record['@type']) ? record['@type'] : [record['@type']]
    if (types.some((type) => typeof type === 'string' && STRUCTURED_DATA_SITE_TYPES.has(type))) return
    for (const [key, value] of Object.entries(record)) {
      if (typeof value === 'string' && STRUCTURED_DATA_TEXT_KEYS.has(key)) texts.push(normalizeStructuredDataLabel(value))
      else walk(value)
    }
  }
  for (const script of collectHtmlScripts(html)) {
    if (script.type !== 'application/ld+json') continue
    try {
      walk(JSON.parse(executableScriptBody(script)))
    } catch {
      // Leave malformed JSON-LD intact; it must not prevent the page translation.
    }
  }
  return texts
}

// JSON-LD shares translations with page copy and translates schema-only text. Point the page's own URL and its breadcrumb
// trail at the localized paths so structured data agrees with the canonical URL of the translated page.
// Site-wide identities (organization, website) keep their English URL on purpose.
// Text fields reuse the same translations as visible text and metadata.
function isStructuredDataSiteEntity(type: unknown): boolean {
  return (Array.isArray(type) ? type : [type]).some((entry) => typeof entry === 'string' && STRUCTURED_DATA_SITE_TYPES.has(entry))
}

function isStructuredDataPageUrl(value: string, requestUrl: URL, pagePath: string): boolean {
  try {
    const url = new URL(value)
    const pathname = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`
    return url.host === requestUrl.host && pathname === pagePath && !STRUCTURED_DATA_SITE_ID_HASHES.has(url.hash)
  } catch {
    return false
  }
}

type StructuredDataWalkContext = {
  requestUrl: URL
  locale: Locale
  pagePath: string
  labels?: ReadonlyMap<string, string>
}

function localizeStructuredDataNode(node: unknown, ctx: StructuredDataWalkContext, inBreadcrumb: boolean, inItemList: boolean): unknown {
  if (Array.isArray(node)) return node.map((entry) => localizeStructuredDataNode(entry, ctx, inBreadcrumb, inItemList))
  if (!node || typeof node !== 'object') return node
  const record = node as Record<string, unknown>
  // On the homepage the site entities share the page URL, so they are matched by type and left alone.
  if (!inBreadcrumb && isStructuredDataSiteEntity(record['@type'])) return node
  const breadcrumb = inBreadcrumb || record['@type'] === 'BreadcrumbList'
  const itemList = inItemList || record['@type'] === 'ItemList' || record['@type'] === 'ListItem'
  const result: Record<string, unknown> = {}
  let describesPage = false
  for (const [key, value] of Object.entries(record)) {
    // Avoid shipping untranslated English articleBody inside a localized NewsArticle claiming inLanguage: locale.
    if (key === 'articleBody') continue
    if (typeof value === 'string' && STRUCTURED_DATA_URL_KEYS.has(key) && (breadcrumb || itemList || isStructuredDataPageUrl(value, ctx.requestUrl, ctx.pagePath))) {
      result[key] = localizeHref(value, ctx.locale, ctx.requestUrl)
      if (key === 'url' && !breadcrumb && !itemList) describesPage = true
    } else if (typeof value === 'string' && STRUCTURED_DATA_TEXT_KEYS.has(key)) {
      result[key] = ctx.labels?.get(normalizeStructuredDataLabel(value)) ?? value
    } else {
      result[key] = localizeStructuredDataNode(value, ctx, breadcrumb, itemList)
    }
  }
  if (describesPage || typeof result.inLanguage === 'string') result.inLanguage = ctx.locale
  return result
}

function localizeStructuredData(html: string, requestUrl: URL, locale: Locale, basePath: string, labels?: ReadonlyMap<string, string>): string {
  const ctx: StructuredDataWalkContext = {
    requestUrl,
    locale,
    pagePath: basePath.endsWith('/') ? basePath : `${basePath}/`,
    labels,
  }
  return html.replace(/(<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>)([\s\S]*?)(<\/script>)/gi, (match, open: string, body: string, close: string) => {
    try {
      return `${open}${JSON.stringify(localizeStructuredDataNode(JSON.parse(body), ctx, false, false)).replaceAll('<', String.raw`\u003c`)}${close}`
    } catch {
      return match
    }
  })
}

function rewriteMetadataAndLinks(html: string, requestUrl: URL, locale: Locale, options?: LocalizedHtmlOptions): string {
  const basePath = stripLocalePrefix(requestUrl.pathname)
  const localizedUrl = localizedAbsoluteUrl(requestUrl, locale, basePath)
  const preserveLanguage = options?.preserveDocumentLanguage || options?.isErrorPage
  let rewritten = preserveLanguage ? html : updateHtmlLang(html, locale)

  rewritten = removeHreflangAlternateLinks(rewritten)
  if (options?.isErrorPage) {
    rewritten = removeTagsByAttribute(rewritten, 'link', 'rel', 'canonical')
  } else {
    rewritten = setLinkRel(rewritten, 'canonical', `<link rel="canonical" href="${escapeHtmlAttribute(localizedUrl)}" />`)
    rewritten = insertAfterFirstTagByAttribute(rewritten, 'link', 'rel', 'canonical', alternateLinks(requestUrl, basePath))
    rewritten = removeTagsByAttribute(rewritten, 'meta', 'property', 'og:locale')
    rewritten = removeTagsByAttribute(rewritten, 'meta', 'property', 'og:locale:alternate')
    rewritten = insertBeforeClosingTag(
      rewritten,
      'head',
      [
        `<meta property="og:locale" content="${localeNames[locale].replace('-', '_')}" />`,
        ...ALL_LOCALES.filter((other) => other !== locale).map((other) => `<meta property="og:locale:alternate" content="${localeNames[other].replace('-', '_')}" />`),
      ].join('\n'),
    )
    rewritten = setMetaContent(rewritten, 'property', 'og:url', localizedUrl)
    rewritten = setMetaContent(rewritten, 'property', 'twitter:url', localizedUrl)
    rewritten = setMetaContent(rewritten, 'name', 'twitter:url', localizedUrl)
  }
  rewritten = localizeUrlAttributes(rewritten, locale, basePath, requestUrl)
  if (!options?.isErrorPage) {
    rewritten = localizeStructuredData(rewritten, requestUrl, locale, basePath, options?.structuredDataLabels)
    rewritten = expandShortMetaDescriptions(rewritten, locale)
  }
  rewritten = updateFooterLanguageButton(rewritten, locale)
  if (!rewritten.includes('capgo-edge-language-selector-hash')) {
    rewritten = insertBeforeClosingTag(rewritten, 'body', languageSelectorHashScript())
  }

  return rewritten
}

async function purgeTranslatedPageCache(env: Env, requestUrl: URL, locale: Locale, requireManifestSync = true): Promise<void> {
  const cacheKey = cacheKeyFor(requestUrl, locale)
  try {
    await caches.default.delete(cacheKey)
    await caches.default.delete(pendingKeyFor(requestUrl, locale))
    await caches.default.delete(pageR2MissKeyFor(requestUrl, locale))
    await caches.default.delete(sourceCheckKeyFor(requestUrl, locale))
    await caches.default.delete(englishSourceHtmlKeyFor(requestUrl))
    invalidateIsolateTranslationReadiness(env.TRANSLATION_STORE, requestUrl)
    await caches.default.delete(translationReadinessCacheKey(requestUrl))
  } catch (error) {
    console.error('Failed to purge translated page edge cache', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
  }

  try {
    const key = await translationStoreKey('pages', requestUrl, locale)
    await env.TRANSLATION_STORE.delete(key)
    await deletePartialTranslationStateSafely(env, requestUrl, locale)
    await syncTranslationReadinessManifest(env, requestUrl, locale, false, { invalidateEdgeCache: true })
  } catch (error) {
    console.error('Failed to purge translated page from R2', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
    if (requireManifestSync) throw error
  }
}

async function fetchBrandedGoneShellHtml(request: Request, env: Env, requestUrl: URL): Promise<{ html: string; headers: Headers } | null> {
  try {
    let shellUrl = new URL(requestUrl)
    shellUrl.pathname = '/410/'
    let originResponse = await env.WEB.fetch(new Request(createOriginRequest(request, shellUrl), { method: 'GET' }))

    for (let hops = 0; hops < 3 && isRedirect(originResponse); hops += 1) {
      const location = originResponse.headers.get('Location')
      if (!location) break
      shellUrl = new URL(location, shellUrl)
      originResponse = await env.WEB.fetch(new Request(createOriginRequest(request, shellUrl), { method: 'GET' }))
    }

    if (isHtmlResponse(originResponse) && (originResponse.ok || originResponse.status === 404 || originResponse.status === 410)) {
      const headers = new Headers(originResponse.headers)
      headers.set('Content-Type', 'text/html; charset=utf-8')
      return { html: await originResponse.text(), headers }
    }

    return null
  } catch (error) {
    console.error('Failed to fetch branded gone shell', { pathname: requestUrl.pathname, error: errorMessage(error) })
    return null
  }
}

async function serveGonePathResponse(request: Request, env: Env, requestUrl: URL, locale: Locale, ctx: WorkerExecutionContext | undefined, isHead: boolean): Promise<Response> {
  scheduleTranslationBackgroundTask(ctx, purgeTranslatedPageCache(env, requestUrl, locale, false))

  const shell = await fetchBrandedGoneShellHtml(request, env, requestUrl)
  if (shell) {
    const response = createTranslatedHtmlResponse(
      new Response(shell.html, {
        status: 410,
        statusText: 'Gone',
        headers: shell.headers,
      }),
      shell.html,
      requestUrl,
      locale,
      { preserveDocumentLanguage: true },
    )
    return withResponseHeaders(response, 'BYPASS', locale, isHead)
  }

  return withResponseHeaders(new Response(isHead ? null : 'Gone', { status: 410, statusText: 'Gone' }), 'BYPASS', locale, isHead)
}

async function loadSourceHtml(request: Request, env: Env, requestUrl: URL, locale: Locale): Promise<SourceHtmlResult> {
  const originResponse = await fetchEnglishOrigin(request, env, requestUrl)
  if (isRedirect(originResponse)) return { type: 'response', response: localizeRedirect(originResponse, requestUrl, locale) }
  // Keep branded 404/410 pages, but localize links/canonicals for the active locale.
  if (isHtmlResponse(originResponse) && (originResponse.status === 404 || originResponse.status === 410)) {
    const sourceHtml = await originResponse.text()
    return {
      type: 'response',
      response: createTranslatedHtmlResponse(
        new Response(sourceHtml, {
          status: originResponse.status,
          statusText: originResponse.statusText,
          headers: originResponse.headers,
        }),
        sourceHtml,
        requestUrl,
        locale,
      ),
    }
  }
  if (!isHtmlResponse(originResponse) || !originResponse.ok) return { type: 'response', response: originResponse }

  const contentLength = Number.parseInt(originResponse.headers.get('Content-Length') || '0', 10)
  if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) {
    throw new Error(`Source HTML is too large to translate: ${contentLength} bytes`)
  }

  const sourceHtml = await originResponse.text()
  if (new TextEncoder().encode(sourceHtml).length > MAX_HTML_BYTES) {
    throw new Error(`Source HTML is too large to translate after download: ${sourceHtml.length} characters`)
  }

  return { type: 'html', originResponse, sourceHtml }
}

function createTranslatedHtmlResponse(originResponse: Response, translatedHtml: string, requestUrl: URL, locale: Locale, options?: LocalizedHtmlOptions): Response {
  const isErrorPage = options?.isErrorPage || originResponse.status === 404 || originResponse.status === 410
  const localizedHtml = rewriteMetadataAndLinks(translatedHtml, requestUrl, locale, isErrorPage ? { ...options, isErrorPage: true, preserveDocumentLanguage: true } : options)
  const headers = new Headers(originResponse.headers)
  headers.set('Content-Type', 'text/html; charset=utf-8')
  if (isErrorPage) headers.set('X-Robots-Tag', 'noindex, follow')
  headers.delete('Content-Length')
  return new Response(localizedHtml, {
    status: originResponse.status,
    statusText: originResponse.statusText,
    headers,
  })
}

async function sendTranslationJob(env: Env, job: TranslationJob, delaySeconds?: number): Promise<void> {
  const queue = job.priority && env.TRANSLATION_PRIORITY_QUEUE ? env.TRANSLATION_PRIORITY_QUEUE : env.TRANSLATION_QUEUE
  if (delaySeconds && delaySeconds > 0) await queue.send(job, { delaySeconds })
  else await queue.send(job)
}

async function translationCoordinatorName(requestUrl: URL, locale: Locale): Promise<string> {
  return await sha256Hex(`${TRANSLATION_CACHE_VERSION}:${locale}:${canonicalTranslationStoreUrl(requestUrl, locale)}`)
}

function isRateLimitError(error: unknown): boolean {
  const record = recordOf(error)
  return record?.status === 429 || /\b429\b|rate.?limit|too many requests/i.test(errorMessage(error))
}

function translationRetryDelay(error: unknown, attempts = 1): number {
  if (!isRateLimitError(error)) return TRANSLATION_QUEUE_RETRY_DELAY_SECONDS
  return Math.min(3600, 120 * 2 ** Math.min(Math.max(attempts - 1, 0), 5)) + Math.floor(Math.random() * 30)
}

function translationDeferRetryDelaySeconds(deferUntilMs: number, now = Date.now()): number {
  const remainingSeconds = Math.ceil((deferUntilMs - now) / 1000)
  return Math.min(TRANSLATION_QUEUE_MAX_RETRY_DELAY_SECONDS, Math.max(60, remainingSeconds))
}

type QueueMessageLike = { attempts?: number; retry?: (options: { delaySeconds: number }) => void }

function translationQueueCanMessageRetry(message: QueueMessageLike): boolean {
  return (message.attempts ?? 1) < TRANSLATION_QUEUE_MAX_DELIVERIES && typeof message.retry === 'function'
}

async function scheduleTranslationQueueDeferral(env: Env, job: TranslationJob, message: QueueMessageLike, deferUntilMs: number): Promise<void> {
  const delaySeconds = translationDeferRetryDelaySeconds(deferUntilMs)
  if (translationQueueCanMessageRetry(message)) {
    message.retry!({ delaySeconds })
    return
  }
  const warnRedispatchFailed = (extra?: Record<string, unknown>) => {
    console.warn('Could not redispatch deferred translation job after queue deliveries exhausted', {
      pathname: logPathnameFromUrl(job.url),
      locale: job.locale,
      jobId: job.jobId,
      deferUntil: new Date(deferUntilMs).toISOString(),
      ...extra,
    })
  }
  try {
    const redispatch = await coordinatorAction(env, { ...job, deferUntil: deferUntilMs }, 'reschedule')
    if (redispatch.queued !== true) {
      warnRedispatchFailed({ obsolete: redispatch.obsolete === true })
    }
  } catch (redispatchError) {
    warnRedispatchFailed({ error: errorMessage(redispatchError) })
  }
}

async function coordinatorAction(
  env: Env,
  job: TranslationJob,
  action: string,
): Promise<{
  queued?: boolean
  claimed?: boolean
  busy?: boolean
  deferredUntil?: number
  obsolete?: boolean
  alreadyPending?: boolean
  coordinatorDeferred?: boolean
  coordinatorBusy?: boolean
}> {
  if (!env.TRANSLATION_COORDINATOR) {
    if (action === 'enqueue' || action === 'continue') await sendTranslationJob(env, job)
    if (action === 'reschedule') {
      const delaySeconds = job.deferUntil ? translationDeferRetryDelaySeconds(job.deferUntil) : undefined
      await sendTranslationJob(env, job, delaySeconds)
      return { queued: true }
    }
    return { queued: true, claimed: true }
  }
  const url = new URL(job.url)
  const id = env.TRANSLATION_COORDINATOR.idFromName(await translationCoordinatorName(url, job.locale))
  const response = await env.TRANSLATION_COORDINATOR.get(id).fetch(`https://translation-coordinator/${action}`, {
    method: 'POST',
    body: JSON.stringify({ ...job, url: canonicalTranslationStoreUrl(url, job.locale) }),
  })
  if (!response.ok) throw new Error(`Translation coordinator ${action} failed: ${response.status}`)
  return await response.json()
}

type CoordinateEnqueueResult = 'queued' | 'already_pending' | 'coordinator_deferred' | 'coordinator_busy' | 'declined'

async function coordinateTranslationJob(env: Env, job: TranslationJob): Promise<CoordinateEnqueueResult> {
  const result = await coordinatorAction(env, job, 'enqueue')
  if (result.queued === true) return 'queued'
  if (result.alreadyPending === true) return 'already_pending'
  if (result.coordinatorDeferred === true) return 'coordinator_deferred'
  if (result.coordinatorBusy === true) return 'coordinator_busy'
  return 'declined'
}

async function clearTranslationCoordinatorSafely(env: Env, requestUrl: URL, locale: Locale, job: TranslationJob): Promise<void> {
  try {
    await coordinatorAction(env, job, 'complete')
  } catch (error) {
    console.error('Failed to clear translation coordinator', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
  }
}

// Only pages listed in the English sitemaps are translated. Everything else (bot probes,
// soft 404s, stale or typo links, noindex pages) redirects to English with no AI call.
const SITEMAP_INDEX_PATH = '/sitemap-index.xml'
const SITEMAP_CACHE_MS = 60 * 60 * 1000
const SITEMAP_MAX_FILES = 50
let sitemapPathsCache: { paths: ReadonlySet<string> | 'all'; loadedAt: number } | null = null

// Tests seed the sitemap instead of serving one from every mocked origin.
function seedSitemapPathsForTest(paths: ReadonlySet<string> | 'all' | null): void {
  sitemapPathsCache = paths === null ? null : { paths, loadedAt: Number.POSITIVE_INFINITY }
}

function sitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) => decodeHtmlEntities(match[1]))
}

async function fetchSitemapXml(env: Env, request: Request, requestUrl: URL, pathname: string): Promise<string> {
  const sitemapUrl = new URL(pathname, requestUrl)
  const originRequest = createOriginRequest(new Request(sitemapUrl.toString(), { method: 'GET', headers: request.headers }), sitemapUrl)
  for (const service of [env.WEB, env.DOCS]) {
    const response = await service.fetch(originRequest.clone())
    if (!response.ok) continue
    const xml = await response.text()
    // A soft 404 page is not a sitemap: try the other origin instead of reading zero pages.
    if (/<(?:urlset|sitemapindex)\b/i.test(xml)) return xml
  }
  throw new Error(`Sitemap ${pathname} is unavailable`)
}

// Throws when the sitemaps cannot be read, so the queue retries later instead of
// translating an unknown page or wrongly redirecting a real one.
async function englishSitemapPaths(env: Env, request: Request, requestUrl: URL): Promise<ReadonlySet<string> | 'all'> {
  if (sitemapPathsCache && Date.now() - sitemapPathsCache.loadedAt < SITEMAP_CACHE_MS) return sitemapPathsCache.paths
  const index = await fetchSitemapXml(env, request, requestUrl, SITEMAP_INDEX_PATH)
  const files = sitemapLocs(index).slice(0, SITEMAP_MAX_FILES)
  const paths = new Set<string>()
  for (const file of files) {
    const locs = sitemapLocs(await fetchSitemapXml(env, request, requestUrl, new URL(file).pathname))
    if (locs.length === 0) throw new Error(`Sitemap ${file} lists no pages`)
    for (const loc of locs) {
      const pathname = new URL(loc).pathname
      if (extractLocale(pathname) === null) paths.add(withTrailingSlash(pathname))
    }
  }
  if (paths.size === 0) throw new Error('English sitemaps list no pages')
  sitemapPathsCache = { paths, loadedAt: Date.now() }
  return paths
}

function metaAttribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag)
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined
}

function hasNoindexRobots(html: string): boolean {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0]
    if (
      /^(?:robots|googlebot)$/i.test(metaAttribute(tag, 'name') ?? '') &&
      (metaAttribute(tag, 'content') ?? '').split(',').some((directive) => /^(?:noindex|none)$/i.test(directive.trim()))
    )
      return true
  }
  return false
}

async function untranslatablePageReason(env: Env, request: Request, requestUrl: URL, sourceHtml: string): Promise<string | null> {
  if (hasNoindexRobots(sourceHtml)) return 'noindex'
  const englishPath = withTrailingSlash(stripLocalePrefix(requestUrl.pathname))
  const paths = await englishSitemapPaths(env, request, requestUrl)
  return paths === 'all' || paths.has(englishPath) ? null : 'not-in-sitemap'
}

// Source hash that also changes when a page joins or leaves the sitemap, or gains or
// loses noindex. Eligible pages keep the plain hash (stored translations stay valid);
// skipped pages hash differently, so the existing freshness checks refresh a page whose
// eligibility changed even when its English HTML did not. When the sitemap cannot be
// read on the request path, the plain hash keeps serving what is stored.
async function eligibilityAwareSourceHash(
  env: Env,
  request: Request,
  requestUrl: URL,
  locale: Locale,
  sourceHtml: string,
  strict = false,
): Promise<{ hash: string; skipReason: string | null }> {
  let skipReason: string | null = null
  try {
    skipReason = await untranslatablePageReason(env, request, requestUrl, sourceHtml)
  } catch (error) {
    if (strict) throw error
    console.warn('Translation eligibility check failed', { pathname: requestUrl.pathname, error: errorMessage(error) })
  }
  const hash = await translationSourceHash(locale, sourceHtml)
  return { hash: skipReason ? await sha256Hex(`skip:${skipReason}:${hash}`) : hash, skipReason }
}

function englishPageRedirect(requestUrl: URL): Response {
  const englishUrl = new URL(requestUrl)
  englishUrl.pathname = stripLocalePrefix(englishUrl.pathname)
  return new Response(null, { status: 302, headers: { Location: `${englishUrl.pathname}${englishUrl.search}` } })
}

function buildMissingSegmentBatches(entries: readonly ResolvedPageSegmentEntry[]): ResolvedPageSegmentEntry[][] {
  const batches: ResolvedPageSegmentEntry[][] = []
  let currentBatch: ResolvedPageSegmentEntry[] = []
  let currentLength = 0

  const flushCurrentBatch = (): void => {
    if (currentBatch.length === 0) return
    batches.push(currentBatch)
    currentBatch = []
    currentLength = 0
  }

  for (const entry of entries) {
    if (entry.navGuard) {
      flushCurrentBatch()
      batches.push([entry])
      continue
    }

    const nextLength = currentLength + entry.text.length
    if (currentBatch.length > 0 && (nextLength > MAX_AI_BATCH_CHARS || currentBatch.length >= MAX_BATCH_ITEMS)) {
      flushCurrentBatch()
    }
    currentBatch.push(entry)
    currentLength += entry.text.length
  }

  flushCurrentBatch()
  return batches
}

async function refreshCacheIncrementally(
  request: Request,
  env: Env,
  requestUrl: URL,
  locale: Locale,
  cacheKey: Request,
  expectedSourceHash?: string,
  priority = false,
  job?: TranslationJob,
  storedPage?: Response | null,
  attempt = 1,
): Promise<boolean> {
  const shouldCheckPartialState = job?.reason === 'continue' || attempt > 1
  let hadPartialState = false
  let wrotePartialState = false
  const cleanupPartialStateIfNeeded = async (): Promise<void> => {
    if (hadPartialState || wrotePartialState || shouldCheckPartialState) {
      await deletePartialTranslationStateSafely(env, requestUrl, locale)
    }
  }

  const renderRequest = request.method === 'GET' ? request : new Request(request, { method: 'GET' })
  const source = await loadSourceHtml(renderRequest, env, requestUrl, locale)
  if (source.type === 'response') {
    if (source.response.status === 404 || source.response.status === 410) {
      // Purge any previously stored translation so removed pages stop serving stale 200s,
      // while still avoiding caching 404/410 error responses in R2 or edge cache.
      if (storedPage !== null) {
        await purgeTranslatedPageCache(env, requestUrl, locale)
      } else {
        await cleanupPartialStateIfNeeded()
        // Reconcile the readiness manifest even when the stored page is already absent (for example,
        // after an earlier purge attempt deleted the page but failed during manifest sync). Only
        // create a missing manifest on retries so random 404s do not allocate manifests.
        await syncTranslationReadinessManifest(env, requestUrl, locale, false, {
          invalidateEdgeCache: attempt > 1,
          createIfMissing: attempt > 1,
        })
      }
      return true
    }
    if (isStableTerminalResponse(source.response)) {
      const existingTerminal = storedPage !== undefined ? storedPage : null
      const sameTerminal =
        existingTerminal !== null &&
        existingTerminal.status === source.response.status &&
        (existingTerminal.headers.get('Location') ?? '') === (source.response.headers.get('Location') ?? '') &&
        Date.now() - readTranslatedAt(existingTerminal) <= FRESH_MS
      const cachedResponse = toCachedResponse(source.response.clone())
      if (sameTerminal) {
        await caches.default.put(cacheKey, withEdgeCacheTtl(cachedResponse))
        await syncTranslationReadinessManifest(env, requestUrl, locale, false)
      } else {
        await cacheTranslatedResponse(env, requestUrl, locale, cacheKey, cachedResponse, { hadExistingPage: existingTerminal !== null })
      }
      await cleanupPartialStateIfNeeded()
      return true
    }

    throw new Error(`Translation source returned transient response: ${source.response.status} ${source.response.statusText}`)
  }

  // Checked before reusing a stored translation, so a page that leaves the sitemap or
  // gains noindex stops being served in this locale. Strict: an unreadable sitemap fails
  // the job so the queue retries.
  const { hash: sourceHash, skipReason } = await eligibilityAwareSourceHash(env, renderRequest, requestUrl, locale, source.sourceHtml, true)
  // The queue job already read the stored page; reuse it instead of a second R2 read.
  const existing = storedPage !== undefined ? storedPage : await readStoredTranslatedResponse(env, requestUrl, locale)
  if (skipReason) {
    // Not a real public page: send visitors to the English page and keep the redirect
    // stored, so bots and stale links never spend Workers AI calls on it.
    console.log('Translation skipped', { pathname: requestUrl.pathname, locale, reason: skipReason })
    const cachedResponse = toCachedResponse(englishPageRedirect(requestUrl), sourceHash)
    if (existing && readTranslationSourceHash(existing) === sourceHash) {
      await caches.default.put(cacheKey, withEdgeCacheTtl(cachedResponse))
      await syncTranslationReadinessManifest(env, requestUrl, locale, false)
    } else {
      await cacheTranslatedResponse(env, requestUrl, locale, cacheKey, cachedResponse, { hadExistingPage: existing !== null })
    }
    await cleanupPartialStateIfNeeded()
    return true
  }
  if (existing?.ok && isHtmlResponse(existing) && readTranslationSourceHash(existing) === sourceHash) {
    // Already current in R2: only refill the edge cache and reconcile the readiness manifest.
    await caches.default.put(cacheKey, withEdgeCacheTtl(toCachedResponse(existing.clone(), sourceHash)))
    await reconcileResponseReadinessManifest(env, requestUrl, locale, existing)
    await cleanupPartialStateIfNeeded()
    return true
  }
  // Starts from the previous page's translations; only what this page uses is kept.
  const previousPageMemory = storedPageMemoryOf(existing)
  const pageMemory = new Map<string, string>()
  const pageMemoryReader: PageMemory = {
    get: (name) => pageMemory.get(name) ?? previousPageMemory.get(name),
    set: (name, value) => pageMemory.set(name, value),
  }
  const { parts, segments } = collectSegments(source.sourceHtml)
  if (segments.length === 0) {
    const response = createTranslatedHtmlResponse(source.originResponse, source.sourceHtml, requestUrl, locale)
    const cachedResponse = toCachedResponse(response.clone(), sourceHash)
    await cacheTranslatedResponse(env, requestUrl, locale, cacheKey, cachedResponse, { hadExistingPage: existing !== null })
    await cleanupPartialStateIfNeeded()
    return true
  }

  if (expectedSourceHash && expectedSourceHash !== sourceHash) {
    console.log('Translation source changed during continuation', { pathname: requestUrl.pathname, locale })
  }
  const state = shouldCheckPartialState ? await readPartialTranslationState(env, requestUrl, locale, sourceHash) : null
  if (state) {
    hadPartialState = true
    for (const [name, value] of Object.entries(state.memory ?? {})) pageMemory.set(name, value)
  }

  // Resolve every unique segment across the whole page against page memory, isolate/edge cache,
  // and R2 before calling Workers AI. Only genuinely missing/due segments are batched for AI,
  // avoiding one 850-token system-prompt call per batch for a single changed or missing string.
  const contexts = resolveTranslationContexts(segments.map((segment) => segment.text))
  const segmentKeys = await Promise.all(segments.map((segment, index) => translationMemoryKey(locale, segment.text, contexts[index] ?? '')))
  const uniqueByKey = new Map<string, { key: string; text: string; navGuard: boolean }>()
  for (let index = 0; index < segments.length; index += 1) {
    const key = segmentKeys[index]
    const navGuard = isNavGuardSegment(segments[index])
    const entry = uniqueByKey.get(key)
    if (!entry) {
      uniqueByKey.set(key, { key, text: segments[index].text, navGuard })
    } else if (navGuard && !entry.navGuard) {
      entry.navGuard = true
    }
  }

  const { resolved, missing } = await resolveUniqueSegmentsFromMemory(env, locale, [...uniqueByKey.values()], pageMemoryReader, {
    abortOnBudgetExhausted: true,
  })
  const missingBatches = buildMissingSegmentBatches(missing)
  const jobDeadline = Date.now() + 8 * 60 * 1000
  let lastCheckpointAt = Date.now()
  let translatedInThisJob = 0
  let batchIndex = 0

  while (batchIndex < missingBatches.length && translatedInThisJob < TRANSLATION_BATCHES_PER_QUEUE_JOB && Date.now() < jobDeadline) {
    const newlyTranslated = await translateMissingSegmentEntries(env, locale, missingBatches[batchIndex], requestUrl.pathname, pageMemoryReader)
    for (const [key, value] of newlyTranslated) resolved.set(key, value)
    translatedInThisJob += 1
    batchIndex += 1

    // Only checkpoint partial state to R2 during long multi-minute AI jobs; fast/cached
    // pages finish in one job with zero intermediate R2 PUTs.
    if (batchIndex < missingBatches.length && Date.now() - lastCheckpointAt >= PARTIAL_STATE_CHECKPOINT_MS) {
      await writePartialTranslationState(env, requestUrl, locale, {
        cacheVersion: TRANSLATION_CACHE_VERSION,
        locale,
        sourceHash,
        batchCount: missingBatches.length,
        translatedBatches: [],
        updatedAt: Date.now(),
        memory: Object.fromEntries(pageMemory),
      })
      wrotePartialState = true
      lastCheckpointAt = Date.now()
    }
  }

  if (batchIndex < missingBatches.length) {
    await writePartialTranslationState(env, requestUrl, locale, {
      cacheVersion: TRANSLATION_CACHE_VERSION,
      locale,
      sourceHash,
      batchCount: missingBatches.length,
      translatedBatches: [],
      updatedAt: Date.now(),
      memory: Object.fromEntries(pageMemory),
    })
    wrotePartialState = true
    await putTranslationPendingMarkerSafely(requestUrl, locale, 'continue', priority, sourceHash)
    await coordinatorAction(
      env,
      {
        ...job,
        url: requestUrl.toString(),
        locale,
        cacheVersion: TRANSLATION_CACHE_VERSION,
        reason: 'continue',
        sourceHash,
        priority,
      },
      'continue',
    )
    console.log('Translation queue job continued', { pathname: requestUrl.pathname, locale, batchIndex, batchCount: missingBatches.length })
    return false
  }

  const translations = segments.map((segment, index) => resolved.get(segmentKeys[index]) ?? segment.text)
  if (translations.length !== segments.length) {
    throw new Error(`Partial translation produced ${translations.length} strings for ${segments.length} HTML segments`)
  }
  assertTranslatedBody(LANGUAGE_NAMES[locale], segments, translations)

  const targetLanguage = LANGUAGE_NAMES[locale]
  const navGuard = await stabilizeNavGuardTranslations(segments, translations, (text) => translateSingleText(env, targetLanguage, text, requestUrl.pathname))
  if (navGuard.outcome !== 'ok') {
    console.warn(
      navGuard.outcome === 'retranslated'
        ? 'Nav translation guard failed; retranslated guarded header links'
        : 'Nav translation guard failed after retranslation; keeping English nav labels',
      { pathname: requestUrl.pathname, locale, error: navGuard.error },
    )
  }

  let translatedHtml = renderTranslatedHtml(parts, segments, translations)
  try {
    assertRenderedNavLinkIntegrity(source.sourceHtml, translatedHtml)
  } catch (error) {
    console.warn('Rendered nav link integrity failed; keeping English nav labels', {
      pathname: requestUrl.pathname,
      locale,
      error: errorMessage(error),
    })
    for (const index of navGuardSegmentIndexes(segments)) {
      translations[index] = segments[index].text
    }
    translatedHtml = renderTranslatedHtml(parts, segments, translations)
    assertRenderedNavLinkIntegrity(source.sourceHtml, translatedHtml)
  }
  const response = createTranslatedHtmlResponse(source.originResponse, translatedHtml, requestUrl, locale, {
    structuredDataLabels: collectStructuredDataLabels(segments, translations),
  })
  if (response.ok && isHtmlResponse(response)) {
    const cachedResponse = toCachedResponse(response.clone(), sourceHash)
    await cacheTranslatedResponse(env, requestUrl, locale, cacheKey, cachedResponse, { pageMemory, hadExistingPage: existing !== null })
  }
  await cleanupPartialStateIfNeeded()
  return true
}

type EnqueueTranslationDisposition = 'queued' | 'pending' | 'declined' | 'coordinator_deferred' | 'coordinator_busy'

async function enqueueTranslation(
  env: Env,
  requestUrl: URL,
  locale: Locale,
  reason: TranslationQueueReason,
  priority: boolean,
  sourceHash?: string,
): Promise<EnqueueTranslationDisposition> {
  const pendingKey = pendingKeyFor(requestUrl, locale)

  try {
    const pending = await caches.default.match(pendingKey)
    if (pending) {
      const alreadyPriority = pending.headers.get('X-Capgo-Translation-Priority') === '1'
      const pendingSourceHash = pending.headers.get(TRANSLATION_SOURCE_HASH_HEADER)
      if ((!sourceHash || pendingSourceHash === sourceHash) && (alreadyPriority || !priority)) return 'pending'
    }
  } catch (error) {
    console.error('Failed to mark translated page as pending', { pathname: requestUrl.pathname, locale, reason, error: errorMessage(error) })
  }

  const coordination = await coordinateTranslationJob(env, {
    url: requestUrl.toString(),
    locale,
    cacheVersion: TRANSLATION_CACHE_VERSION,
    reason,
    priority,
    sourceHash,
  })
  if (coordination === 'already_pending') {
    await putTranslationPendingMarkerSafely(requestUrl, locale, reason, priority, sourceHash)
    return 'pending'
  }
  if (coordination === 'coordinator_deferred' || coordination === 'coordinator_busy') return coordination
  if (coordination !== 'queued') return 'declined'
  await putTranslationPendingMarkerSafely(requestUrl, locale, reason, priority, sourceHash)
  return 'queued'
}

async function enqueueTranslationSafely(env: Env, requestUrl: URL, locale: Locale, reason: TranslationQueueReason, priority: boolean, sourceHash?: string): Promise<boolean> {
  try {
    const disposition = await enqueueTranslation(env, requestUrl, locale, reason, priority, sourceHash)
    return disposition === 'queued' || disposition === 'pending'
  } catch (error) {
    console.error('Failed to enqueue translated page', { pathname: requestUrl.pathname, locale, reason, error: errorMessage(error) })
    return false
  }
}

function scheduleTranslationBackgroundTask(ctx: WorkerExecutionContext | undefined, task: Promise<unknown>): void {
  if (ctx) {
    ctx.waitUntil(task)
    return
  }
  void task
}

async function markTranslationSourceChecked(
  checkKey: Request,
  knownSourceHash: string | null | undefined,
  maxAgeSeconds = TRANSLATION_SOURCE_CHECK_SECONDS,
): Promise<void> {
  await caches.default.put(
    checkKey,
    new Response(knownSourceHash ?? '', {
      headers: {
        'Cache-Control': `public, max-age=${maxAgeSeconds}`,
        'X-Capgo-Translation-Source-Checked-At': Date.now().toString(),
      },
    }),
  )
}

// Each fetch creates its own URL object. Share the lazy source check between
// the response and waitUntil without retaining a result across requests.
const requestSources = new WeakMap<URL, Promise<{ html: string; hash: string } | null>>()

function currentTranslationSource(env: Env, requestUrl: URL, locale: Locale) {
  const existing = requestSources.get(requestUrl)
  if (existing) return existing
  const source = loadCurrentEnglishSourceHtml(env, requestUrl, locale).then(async (html) => {
    if (!html) return null
    const { hash } = await eligibilityAwareSourceHash(env, new Request(requestUrl.toString()), requestUrl, locale, html)
    return { html, hash }
  })
  requestSources.set(requestUrl, source)
  return source
}

async function translationSourceCheckSuppressed(requestUrl: URL, locale: Locale): Promise<boolean> {
  try {
    return (await caches.default.match(sourceCheckKeyFor(requestUrl, locale))) !== undefined
  } catch {
    // A cache read failure must skip enqueue only; script sync below must still run.
    return true
  }
}

async function checkTranslatedSourceFreshness(env: Env, requestUrl: URL, locale: Locale, translatedResponse: Response, priority: boolean): Promise<void> {
  const checkKey = sourceCheckKeyFor(requestUrl, locale)
  const alreadyChecked = await caches.default.match(checkKey)
  if (alreadyChecked) return

  const knownSourceHash = readTranslationSourceHash(translatedResponse)

  const source = await currentTranslationSource(env, requestUrl, locale)
  if (!source) return
  if (knownSourceHash === source.hash) {
    await markTranslationSourceChecked(checkKey, knownSourceHash)
    return
  }

  const currentSourceHash = source.hash

  try {
    const pendingKey = pendingKeyFor(requestUrl, locale)
    const pending = await caches.default.match(pendingKey)
    const pendingSourceHash = pending?.headers.get(TRANSLATION_SOURCE_HASH_HEADER)
    if (pending && pendingSourceHash === currentSourceHash) {
      const pendingPriority = pending.headers.get('X-Capgo-Translation-Priority') === '1'
      if (!priority || pendingPriority) {
        await markTranslationSourceChecked(checkKey, knownSourceHash)
        return
      }
    }

    const disposition = await enqueueTranslation(env, requestUrl, locale, 'stale', priority, currentSourceHash)
    if (disposition === 'queued' || disposition === 'pending') {
      await markTranslationSourceChecked(checkKey, knownSourceHash)
    } else if (disposition === 'coordinator_deferred' || disposition === 'coordinator_busy') {
      await markTranslationSourceChecked(checkKey, knownSourceHash, TRANSLATION_COORDINATOR_DEFER_BACKOFF_SECONDS)
    }
  } catch (error) {
    console.error('Failed to enqueue stale translated page after source mismatch', {
      pathname: requestUrl.pathname,
      locale,
      error: errorMessage(error),
    })
    await markTranslationSourceChecked(checkKey, knownSourceHash, TRANSLATION_COORDINATOR_DEFER_BACKOFF_SECONDS).catch(() => {})
  }
}

async function readCachedEnglishSourceHtml(requestUrl: URL): Promise<string | null> {
  try {
    const cached = await caches.default.match(englishSourceHtmlKeyFor(requestUrl))
    return cached ? await cached.text() : null
  } catch {
    return null
  }
}

async function writeCachedEnglishSourceHtmlSafely(requestUrl: URL, sourceHtml: string): Promise<void> {
  try {
    await caches.default.put(
      englishSourceHtmlKeyFor(requestUrl),
      new Response(sourceHtml, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': `public, max-age=${TRANSLATION_SOURCE_CHECK_SECONDS}`,
        },
      }),
    )
  } catch (error) {
    console.error('Failed to cache current English source HTML', { pathname: requestUrl.pathname, error: errorMessage(error) })
  }
}

const inflightEnglishSourceHtml = new Map<string, Promise<string | null>>()

async function loadCurrentEnglishSourceHtml(env: Env, requestUrl: URL, locale: Locale): Promise<string | null> {
  const cacheKey = englishSourceHtmlKeyFor(requestUrl).url
  const inflight = inflightEnglishSourceHtml.get(cacheKey)
  if (inflight) return inflight

  const load = (async () => {
    const cached = await readCachedEnglishSourceHtml(requestUrl)
    if (cached) return cached

    const renderRequest = new Request(requestUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'text/html',
      },
    })
    const source = await loadSourceHtml(renderRequest, env, requestUrl, locale)
    if (source.type !== 'html') return null
    await writeCachedEnglishSourceHtmlSafely(requestUrl, source.sourceHtml)
    return source.sourceHtml
  })()

  inflightEnglishSourceHtml.set(cacheKey, load)
  try {
    return await load
  } finally {
    inflightEnglishSourceHtml.delete(cacheKey)
  }
}

async function checkTranslatedSourceFreshnessSafely(env: Env, requestUrl: URL, locale: Locale, translatedResponse: Response, priority: boolean): Promise<void> {
  try {
    await checkTranslatedSourceFreshness(env, requestUrl, locale, translatedResponse, priority)
  } catch (error) {
    console.error('Failed to check translated page source freshness', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
  }
}

function scheduleTranslatedSourceCheck(ctx: WorkerExecutionContext | undefined, env: Env, requestUrl: URL, locale: Locale, translatedResponse: Response, priority: boolean): void {
  scheduleTranslationBackgroundTask(ctx, checkTranslatedSourceFreshnessSafely(env, requestUrl, locale, translatedResponse, priority))
}

function repairCachedSeoMetadata(html: string, locale: Locale, readyLocales: readonly string[] = []): string {
  let repaired = removeTagsByAttribute(html, 'meta', 'property', 'og:locale')
  repaired = removeTagsByAttribute(repaired, 'meta', 'property', 'og:locale:alternate')
  const ogAlternates = readyLocales
    .filter((other): other is Locale => other !== locale && other in localeNames)
    .map((other) => `<meta property="og:locale:alternate" content="${localeNames[other].replace('-', '_')}" />`)
  repaired = insertBeforeClosingTag(repaired, 'head', [`<meta property="og:locale" content="${localeNames[locale].replace('-', '_')}" />`, ...ogAlternates].join('\n'))
  return repaired.replace(/<meta\b[^>]*>/gi, (tag) => {
    const name = readAttributeValue(tag, 'name') || readAttributeValue(tag, 'property')
    if (!name || !['description', 'og:description', 'twitter:description'].includes(name)) return tag
    const value = readAttributeValue(tag, 'content')
    if (!value) return tag
    // Old renders appended this English filler, sometimes truncated mid-sentence.
    const clean = value.replace(/\s+(?:[-–—]\s+)?(?:Manage updates in realtime for your capacitor app|Capgo helps Capacitor teams)[\s\S]*$/i, '').trim()
    return clean && clean !== value ? (replaceTagAttributeValue(tag, 'content', clean) ?? tag) : tag
  })
}

// Pages stored by older renders can still carry the query of the visitor who generated them.
function repairCachedLanguageLinks(html: string, requestUrl: URL): string {
  const basePath = stripLocalePrefix(requestUrl.pathname)
  return html.replace(/<a\b[^>]*>/gi, (tag) => {
    const targetLocale = languageSelectorTargetLocale(tag)
    if (!targetLocale) return tag
    return replaceTagAttributeValue(tag, 'href', languageSelectorHref(basePath, targetLocale, requestUrl)) ?? tag
  })
}

function refreshCachedPageHtml(html: string, requestUrl: URL, locale: Locale, readyLocales: readonly string[]): string {
  return rewriteReadyAlternates(repairCachedLanguageLinks(repairCachedSeoMetadata(html, locale, readyLocales), requestUrl), requestUrl, readyLocales)
}

async function renewTranslatedPage(env: Env, requestUrl: URL, locale: Locale, checked: Response, knownSourceHash: string | null): Promise<void> {
  // Read memory and the version from the same snapshot. A queue consumer may
  // publish a different translation while this request prepares its renewal.
  const key = await translationStoreKey('pages', requestUrl, locale)
  const object = await env.TRANSLATION_STORE.get(key)
  const storedPage = object ? await translatedResponseFromObject(object, locale) : null
  if (object && (!object.etag || !storedPage)) return
  if (storedPage && readTranslationSourceHash(storedPage) !== knownSourceHash) return
  if (storedPage && Date.now() - readTranslatedAt(storedPage) <= FRESH_MS) {
    // Another location renewed the same source while this request checked it.
    await repopulateTranslatedPageCacheSafely(cacheKeyFor(requestUrl, locale), storedPage, requestUrl, locale)
    return
  }

  await cacheTranslatedResponse(env, requestUrl, locale, cacheKeyFor(requestUrl, locale), checked.clone(), {
    onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' },
    pageMemory: storedPageMemoryOf(storedPage),
    hadExistingPage: object !== null,
    requireManifestSync: false,
  })
}

async function serveMatchingStoredTranslation(env: Env, requestUrl: URL, locale: Locale, currentSourceHash: string, readyLocales: readonly string[]): Promise<Response | null> {
  // Another datacenter's queue consumer may have already stored the refreshed translation in R2;
  // check once so the longer edge-cache TTL never delays deploy propagation across POPs.
  const freshStored = await readStoredTranslatedResponseSafely(env, requestUrl, locale)
  if (freshStored?.ok && isHtmlResponse(freshStored) && readTranslationSourceHash(freshStored) === currentSourceHash) {
    const freshHeaders = new Headers(freshStored.headers)
    freshHeaders.set(TRANSLATION_CHECKED_AT_HEADER, Date.now().toString())
    const freshHtml = refreshCachedPageHtml(await freshStored.text(), requestUrl, locale, readyLocales)
    const freshResponse = new Response(freshHtml, { status: freshStored.status, statusText: freshStored.statusText, headers: freshHeaders })
    await repopulateTranslatedPageCacheSafely(cacheKeyFor(requestUrl, locale), freshResponse.clone(), requestUrl, locale)
    return withResponseHeaders(freshResponse, 'HIT', locale, false)
  }
  return null
}

async function serveTranslatedHtml(
  env: Env,
  requestUrl: URL,
  locale: Locale,
  translatedResponse: Response,
  cacheState: 'HIT' | 'STALE',
  originalHtml: string,
  ctx: WorkerExecutionContext | undefined,
  priority: boolean,
): Promise<Response> {
  const status = translatedResponse.status
  const statusText = translatedResponse.statusText
  const responseHeaders = new Headers(translatedResponse.headers)
  const translatedAt = readTranslatedAt(translatedResponse)
  const knownSourceHash = readTranslationSourceHash(translatedResponse)
  const rawReadyLocales = await readyTranslationLocales(env.TRANSLATION_STORE, requestUrl, caches.default)
  // Always include the active served locale so the page never loses its self-referencing hreflang.
  const readyLocales = rawReadyLocales.includes(locale) ? rawReadyLocales : [...rawReadyLocales, locale]
  const translatedHtml = refreshCachedPageHtml(originalHtml, requestUrl, locale, readyLocales)

  const cachedPage = () => withResponseHeaders(new Response(translatedHtml, { status, statusText, headers: responseHeaders }), cacheState, locale, false)
  if (Date.now() - Math.max(translatedAt, Number(responseHeaders.get(TRANSLATION_CHECKED_AT_HEADER)) || 0) < TRANSLATION_SOURCE_CHECK_SECONDS * 1000) {
    return cachedPage()
  }

  try {
    const source = await currentTranslationSource(env, requestUrl, locale)
    if (!source) return cachedPage()
    const { html: englishHtml, hash: currentSourceHash } = source
    const unchanged = knownSourceHash === currentSourceHash
    if (!unchanged) {
      const refreshed = await serveMatchingStoredTranslation(env, requestUrl, locale, currentSourceHash, readyLocales)
      if (refreshed) return refreshed
      if (!(await translationSourceCheckSuppressed(requestUrl, locale))) {
        scheduleTranslationBackgroundTask(ctx, enqueueTranslationSafely(env, requestUrl, locale, 'stale', priority, currentSourceHash))
      }
    }
    // Keep current executable scripts even while a changed page waits in the queue.
    // A rollback can restore the original text hash while the cached page still borrows newer scripts.
    let syncedHtml = unchanged && !responseHeaders.has(TRANSLATION_SCRIPTS_HEADER) ? translatedHtml : syncExecutableScriptsFromEnglish(translatedHtml, englishHtml)
    if (!syncedHtml.includes('capgo-edge-language-selector-hash')) {
      syncedHtml = insertBeforeClosingTag(syncedHtml, 'body', languageSelectorHashScript())
    }
    if (syncedHtml !== translatedHtml) responseHeaders.set(TRANSLATION_SCRIPTS_HEADER, 'synced')
    responseHeaders.set(TRANSLATION_CHECKED_AT_HEADER, Date.now().toString())
    let checked = new Response(syncedHtml, { status, statusText, headers: responseHeaders })
    if (unchanged && cacheState === 'STALE') {
      // The source still matches exactly. Renew the stored page without rebuilding
      // batches, reading segment memory or calling AI.
      checked = toCachedResponse(checked, knownSourceHash ?? undefined)
      await renewTranslatedPage(env, requestUrl, locale, checked, knownSourceHash)
      cacheState = 'HIT'
    } else {
      await repopulateTranslatedPageCacheSafely(cacheKeyFor(requestUrl, locale), checked.clone(), requestUrl, locale)
    }
    return withResponseHeaders(checked, cacheState, locale, false)
  } catch (error) {
    console.error('Failed to sync executable scripts from current English source', {
      pathname: requestUrl.pathname,
      locale,
      error: errorMessage(error),
    })
  }

  return cachedPage()
}

async function serveTranslatedCachedPage(
  env: Env,
  requestUrl: URL,
  locale: Locale,
  translatedResponse: Response,
  cacheState: 'HIT' | 'STALE',
  isHead: boolean,
  ctx: WorkerExecutionContext | undefined,
  priority: boolean,
  edgeKey?: Request,
): Promise<Response> {
  const isMcp = withTrailingSlash(stripLocalePrefix(requestUrl.pathname)) === '/mcp/'
  if ((isHead && !isMcp) || translatedResponse.status !== 200 || !isHtmlResponse(translatedResponse)) return withResponseHeaders(translatedResponse, cacheState, locale, isHead)

  let originalHtml = await translatedResponse.text()
  // A standalone MCP translation is still current before web deploys or after a rollback.
  if (isMcp && !originalHtml.includes('id="agents"') && (await webHasAgentDirectory(env, requestUrl))) {
    // Even a recent edge entry can predate the directory. Another POP may have
    // finished translating it since then. Never promote another incomplete page.
    const stored = edgeKey && (await readStoredTranslatedResponseSafely(env, requestUrl, locale))
    if (!edgeKey || stored?.status !== 200 || !isHtmlResponse(stored)) return temporaryEnglishRedirectResponse(requestUrl, isHead)
    originalHtml = await stored.clone().text()
    if (!originalHtml.includes('id="agents"')) return temporaryEnglishRedirectResponse(requestUrl, isHead)
    await repopulateTranslatedPageCacheSafely(edgeKey, stored, requestUrl, locale)
    translatedResponse = stored
    cacheState = 'HIT'
  }
  if (isHead) return withResponseHeaders(translatedResponse, cacheState, locale, true)

  return serveTranslatedHtml(env, requestUrl, locale, translatedResponse, cacheState, originalHtml, ctx, priority)
}

async function processTranslationJob(job: TranslationJob, env: Env, attempt = 1): Promise<void> {
  if (job.cacheVersion !== TRANSLATION_CACHE_VERSION || !isSupportedLocale(job.locale)) return

  const requestUrl = new URL(job.url)
  requestUrl.pathname = localizedPath(requestUrl.pathname, job.locale)
  const cacheKey = cacheKeyFor(requestUrl, job.locale)
  const pendingKey = pendingKeyFor(requestUrl, job.locale)
  const mayHavePartialState = job.reason === 'continue' || attempt > 1
  let completed = false

  try {
    // Pre-migration jobs still target the retired hub. Its absence from the
    // sitemap would persist an English redirect over the rollback translation.
    if (resolveLegacyPathRedirect(stripLocalePrefix(requestUrl.pathname)) === '/mcp/') {
      completed = true
      return
    }

    const cachedResponse = await caches.default.match(cacheKey)
    if (cachedResponse) {
      if (isTranslatedResponseFreshForJob(cachedResponse, job)) {
        await reconcileResponseReadinessManifest(env, requestUrl, job.locale, cachedResponse.clone())
        if (mayHavePartialState) await deletePartialTranslationStateSafely(env, requestUrl, job.locale)
        completed = true
        return
      }
    }

    const storedResponse = await readStoredTranslatedResponse(env, requestUrl, job.locale)
    if (storedResponse) {
      if (isTranslatedResponseFreshForJob(storedResponse, job)) {
        await repopulateTranslatedPageCacheSafely(cacheKey, storedResponse.clone(), requestUrl, job.locale)
        await reconcileResponseReadinessManifest(env, requestUrl, job.locale, storedResponse.clone())
        if (mayHavePartialState) await deletePartialTranslationStateSafely(env, requestUrl, job.locale)
        completed = true
        return
      }
    }

    const renderRequest = new Request(requestUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'text/html',
        'Accept-Language': job.locale,
      },
    })
    completed = await refreshCacheIncrementally(renderRequest, env, requestUrl, job.locale, cacheKey, job.sourceHash, job.priority === true, job, storedResponse, attempt)
  } finally {
    if (completed) {
      try {
        await caches.default.delete(pendingKey)
      } catch (error) {
        console.error('Failed to clear translated page pending marker', { pathname: requestUrl.pathname, locale: job.locale, error: errorMessage(error) })
      }
      await clearTranslationCoordinatorSafely(env, requestUrl, job.locale, job)
    }
  }
}

async function serveTranslated(request: Request, env: Env, requestUrl: URL, locale: Locale, ctx?: WorkerExecutionContext): Promise<Response> {
  const cacheKey = cacheKeyFor(requestUrl, locale)
  const isHead = request.method === 'HEAD'
  const priority = shouldUsePriorityTranslationQueue(request)

  let cachedResponse = await caches.default.match(cacheKey)
  let uncheckedEdgeKey: Request | undefined = cacheKey
  if (
    cachedResponse &&
    Date.now() - readTranslatedAt(cachedResponse) > FRESH_MS &&
    Date.now() - Number(cachedResponse.headers.get(TRANSLATION_CHECKED_AT_HEADER) || 0) >= TRANSLATION_SOURCE_CHECK_SECONDS * 1000
  ) {
    // A queue job in another datacenter may already have refreshed this page in R2.
    uncheckedEdgeKey = undefined
    const storedResponse = await readStoredTranslatedResponseSafely(env, requestUrl, locale)
    if (storedResponse && readTranslatedAt(storedResponse) > readTranslatedAt(cachedResponse)) {
      await repopulateTranslatedPageCacheSafely(cacheKey, storedResponse.clone(), requestUrl, locale)
      cachedResponse = storedResponse
    }
  }

  if (cachedResponse) {
    const translatedAt = readTranslatedAt(cachedResponse)
    const isStale = Date.now() - translatedAt > FRESH_MS
    if (!isHead) {
      if (isStale && !isHtmlResponse(cachedResponse)) scheduleTranslationBackgroundTask(ctx, enqueueTranslationSafely(env, requestUrl, locale, 'stale', priority))
      else scheduleTranslatedSourceCheck(ctx, env, requestUrl, locale, cachedResponse, priority)
    }
    return await serveTranslatedCachedPage(env, requestUrl, locale, cachedResponse, isStale ? 'STALE' : 'HIT', isHead, ctx, priority, uncheckedEdgeKey)
  }

  const r2MissKey = pageR2MissKeyFor(requestUrl, locale)
  const recentlyMissedR2 = await caches.default.match(r2MissKey).catch(() => undefined)
  let budgetExhausted: DailyAiBudgetResponse | null = null
  if (!recentlyMissedR2) {
    const storedResponse = await readStoredTranslatedResponse(env, requestUrl, locale)
    if (storedResponse) {
      const translatedAt = readTranslatedAt(storedResponse)
      const isStale = Date.now() - translatedAt > FRESH_MS
      await repopulateTranslatedPageCacheSafely(cacheKey, storedResponse.clone(), requestUrl, locale)
      if (!isHead) {
        if (isStale && !isHtmlResponse(storedResponse)) scheduleTranslationBackgroundTask(ctx, enqueueTranslationSafely(env, requestUrl, locale, 'stale', priority))
        else scheduleTranslatedSourceCheck(ctx, env, requestUrl, locale, storedResponse, priority)
      }
      return await serveTranslatedCachedPage(env, requestUrl, locale, storedResponse, isStale ? 'STALE' : 'HIT', isHead, ctx, priority)
    }
    const budgetStatus = await peekDailyAiBudgetStatus(env, { allowPositiveIsolateCache: true })
    budgetExhausted = budgetStatus && !budgetStatus.allowed ? budgetStatus : null
    const missCacheSeconds = budgetExhausted
      ? Math.min(BUDGET_EXHAUSTED_R2_MISS_CACHE_SECONDS, Math.floor((budgetExhausted.resetAt - Date.now()) / 1000))
      : PAGE_R2_MISS_CACHE_SECONDS
    if (missCacheSeconds > 0) {
      await caches.default
        .put(
          r2MissKey,
          new Response('miss', {
            headers: { 'Cache-Control': `public, max-age=${missCacheSeconds}` },
          }),
        )
        .catch(() => {})
    }
  } else {
    const budgetStatus = await peekDailyAiBudgetStatus(env, { allowPositiveIsolateCache: true })
    budgetExhausted = budgetStatus && !budgetStatus.allowed ? budgetStatus : null
  }

  if (budgetExhausted) {
    // Daily AI budget is already exhausted until UTC reset: skip DO enqueue + Queue churn and
    // keep serving the English canonical fallback until budget resets.
    return await temporaryEnglishCrawlerResponse(request, env, requestUrl, locale, isHead)
  }

  const enqueued = await enqueueTranslationSafely(env, requestUrl, locale, 'miss', priority)
  if (!enqueued) return temporaryEnglishRedirectResponse(requestUrl, isHead)
  return await temporaryEnglishCrawlerResponse(request, env, requestUrl, locale, isHead)
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': CLIENT_NO_STORE,
    },
  })
}

async function probeRuntimeStorage(env: Env, requestUrl: URL): Promise<{ cache: true; r2: true }> {
  const nonce = crypto.randomUUID()
  const cacheProbeKey = new Request(`${requestUrl.origin}${TRANSLATION_TEST_ROUTE_PREFIX}/cache/${nonce}`, { method: 'GET' })
  let cachedText = ''
  try {
    await caches.default.put(
      cacheProbeKey,
      new Response(nonce, {
        headers: {
          'Cache-Control': 'public, max-age=60',
        },
      }),
    )
    const cached = await caches.default.match(cacheProbeKey)
    cachedText = cached ? await cached.text() : ''
  } finally {
    try {
      await caches.default.delete(cacheProbeKey)
    } catch {
      // Best-effort cleanup for the test probe.
    }
  }
  if (cachedText !== nonce) throw new Error('Real Cache API probe failed')

  const r2Key = `tests/${nonce}.txt`
  let objectText = ''
  try {
    await env.TRANSLATION_STORE.put(r2Key, nonce)
    const object = await env.TRANSLATION_STORE.get(r2Key)
    objectText = object ? await object.text() : ''
  } finally {
    try {
      await env.TRANSLATION_STORE.delete(r2Key)
    } catch {
      // Best-effort cleanup for the test probe.
    }
  }
  if (objectText !== nonce) throw new Error('Real R2 probe failed')

  return { cache: true, r2: true }
}

function testProbeNumberParam(requestUrl: URL, name: string, defaultValue: number, minimum: number, maximum: number): number {
  const rawValue = requestUrl.searchParams.get(name)
  if (!rawValue) return defaultValue

  const value = Number.parseInt(rawValue, 10)
  if (!Number.isFinite(value)) return defaultValue
  return Math.min(maximum, Math.max(minimum, value))
}

function testProbeLocaleParam(requestUrl: URL): Locale {
  const rawLocale = requestUrl.searchParams.get('locale') || 'es'
  return isSupportedLocale(rawLocale) ? rawLocale : 'es'
}

function testProbePathParam(requestUrl: URL): string {
  const rawPath = requestUrl.searchParams.get('path') || '/'
  const pathUrl = new URL(rawPath, 'https://capgo.app')
  const pathname = normalizePathname(stripLocalePrefix(pathUrl.pathname))
  if (shouldBypassTranslation(pathname)) throw new Error(`Real page probe cannot translate bypassed path: ${pathname}`)
  return `${pathname}${pathUrl.search}`
}

function testProbeCheckParams(requestUrl: URL): string[] {
  return requestUrl.searchParams
    .getAll('check')
    .map((value) => value.trim())
    .filter(Boolean)
}

function findBatchPositionForSegmentIndex(batches: string[][], targetSegmentIndex: number): { batchIndex: number; textIndex: number } | null {
  let segmentIndex = 0
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
    const batch = batches[batchIndex]
    for (let textIndex = 0; textIndex < batch.length; textIndex += 1) {
      if (segmentIndex === targetSegmentIndex) return { batchIndex, textIndex }
      segmentIndex += 1
    }
  }
  return null
}

function findBatchText(segments: Segment[], batches: string[][], expectedText: string): { batchIndex: number; textIndex: number; source: string } | null {
  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex += 1) {
    const segment = segments[segmentIndex]
    if (!segment.inBody || segment.mode !== 'text' || !segment.text.includes(expectedText)) continue

    const position = findBatchPositionForSegmentIndex(batches, segmentIndex)
    if (position) return { ...position, source: segment.text }
  }
  return null
}

function selectBodyProbeChecks(segments: Segment[], batches: string[][], maximum = 3): { check: string; batchIndex: number; textIndex: number; source: string }[] {
  const selected: { check: string; batchIndex: number; textIndex: number; source: string }[] = []
  const fallback: { check: string; batchIndex: number; textIndex: number; source: string }[] = []

  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex += 1) {
    const segment = segments[segmentIndex]
    if (!segment.inBody || segment.mode !== 'text' || !hasAsciiLetter(segment.text)) continue

    const position = findBatchPositionForSegmentIndex(batches, segmentIndex)
    if (!position) continue

    const check = normalizedTranslationValue(segment.text).slice(0, 80)
    const item = { check, ...position, source: segment.text }
    if (shouldCheckUnchangedTranslation(segment.text)) selected.push(item)
    else if (check.length >= 4) fallback.push(item)
    if (selected.length >= maximum) return selected
  }

  return selected.length > 0 ? selected : fallback.slice(0, maximum)
}

async function probeRealPageTranslation(env: Env, requestUrl: URL): Promise<Record<string, unknown>> {
  const locale = testProbeLocaleParam(requestUrl)
  const targetLanguage = LANGUAGE_NAMES[locale]
  const path = testProbePathParam(requestUrl)
  const maxBatches = testProbeNumberParam(requestUrl, 'batches', 2, 1, 4)
  const requiredChecks = testProbeCheckParams(requestUrl)
  const sourceUrl = new URL(path, 'https://capgo.app')
  const sourceResponse = await fetch(sourceUrl.toString(), {
    headers: {
      Accept: 'text/html',
      'Accept-Language': DEFAULT_LOCALE,
      'X-Capgo-Translation-Origin': 'real-page-probe',
      'X-Capgo-Translation-Locale': locale,
    },
  })

  if (!sourceResponse.ok || !isHtmlResponse(sourceResponse)) {
    throw new Error(`Real page probe source failed: ${sourceResponse.status} ${sourceResponse.statusText}`)
  }

  const sourceHtml = await sourceResponse.text()
  const { segments } = collectSegments(sourceHtml)
  const batches = buildBatches(segments)
  if (batches.length === 0) throw new Error(`Real page probe found no translatable segments for ${path}`)

  const selectedBatchIndexes = new Set<number>()
  const batchLimit = Math.min(maxBatches, batches.length)
  for (let batchIndex = 0; batchIndex < batchLimit; batchIndex += 1) {
    selectedBatchIndexes.add(batchIndex)
  }

  const checkSources =
    requiredChecks.length > 0
      ? requiredChecks.map((check) => {
          const found = findBatchText(segments, batches, check)
          if (!found) throw new Error(`Real page probe did not collect required body text for ${path}: ${check}`)
          selectedBatchIndexes.add(found.batchIndex)
          return { check, ...found }
        })
      : selectBodyProbeChecks(segments, batches)
  if (checkSources.length === 0) throw new Error(`Real page probe found no body text checks for ${path}`)
  for (const checkSource of checkSources) {
    selectedBatchIndexes.add(checkSource.batchIndex)
  }

  const translatedBatchMap = new Map<number, string[]>()
  for (const batchIndex of [...selectedBatchIndexes].sort((left, right) => left - right)) {
    translatedBatchMap.set(batchIndex, await translateBatchWithJsonMode(env, targetLanguage, batches[batchIndex], path))
  }

  const sourceTexts = [...translatedBatchMap.keys()].flatMap((batchIndex) => batches[batchIndex])
  const translatedTexts = [...translatedBatchMap.values()].flat()
  const changedCount = translatedTexts.filter((translated, index) => normalizedTranslationValue(translated) !== normalizedTranslationValue(sourceTexts[index] ?? '')).length
  if (changedCount === 0) throw new Error(`Real page probe left ${path} untranslated for ${targetLanguage}`)

  const bodyChecks = checkSources.map(({ check, batchIndex, textIndex, source }) => {
    const translated = translatedBatchMap.get(batchIndex)?.[textIndex] ?? ''
    if (normalizedTranslationValue(translated) === normalizedTranslationValue(source)) {
      throw new Error(`Real page probe left required body text untranslated for ${path}: ${check}`)
    }
    return { check, batchIndex, source, translated }
  })

  return {
    path,
    locale,
    targetLanguage,
    sourceBytes: new TextEncoder().encode(sourceHtml).length,
    segmentCount: segments.length,
    bodySegmentCount: segments.filter((segment) => segment.inBody).length,
    batchCount: batches.length,
    translatedBatchCount: translatedBatchMap.size,
    translatedSegmentCount: translatedTexts.length,
    changedCount,
    bodyChecks,
    samples: translatedTexts.slice(0, 5),
  }
}

async function handleTranslationTestRequest(request: Request, env: Env, requestUrl: URL): Promise<Response> {
  if (request.method !== 'GET') return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)

  try {
    if (requestUrl.pathname === `${TRANSLATION_TEST_ROUTE_PREFIX}/real-page`) {
      const page = await probeRealPageTranslation(env, requestUrl)
      return jsonResponse({
        ok: true,
        model: env.TRANSLATION_MODEL || DEFAULT_MODEL,
        cacheVersion: TRANSLATION_CACHE_VERSION,
        page,
      })
    }

    if (requestUrl.pathname !== `${TRANSLATION_TEST_ROUTE_PREFIX}/real-runtime`) return jsonResponse({ ok: false, error: 'Not found' }, 404)

    const storage = await probeRuntimeStorage(env, requestUrl)
    const translations = await translateBatchWithJsonMode(
      env,
      'Spanish',
      ['Ship updates instantly', 'Pricing', 'Keep Capgo, Capacitor, code, API, SDK, CLI, npm, bun, GitHub, and Cloudflare unchanged.'],
      '/',
    )

    return jsonResponse({
      ok: true,
      model: env.TRANSLATION_MODEL || DEFAULT_MODEL,
      cacheVersion: TRANSLATION_CACHE_VERSION,
      storage,
      translations,
    })
  } catch (error) {
    return jsonResponse({ ok: false, error: errorMessage(error) }, 500)
  }
}

function translationJobFromUnknown(value: unknown): TranslationJob | null {
  const record = recordOf(value)
  if (!record) return null
  if (typeof record.url !== 'string') return null
  if (typeof record.cacheVersion !== 'string') return null
  if (record.reason !== 'miss' && record.reason !== 'stale' && record.reason !== 'continue') return null
  if (typeof record.locale !== 'string' || !isSupportedLocale(record.locale)) return null
  if (record.sourceHash !== undefined && typeof record.sourceHash !== 'string') return null

  return {
    url: record.url,
    locale: record.locale,
    cacheVersion: record.cacheVersion,
    reason: record.reason,
    sourceHash: record.sourceHash,
    priority: record.priority === true,
    jobId: typeof record.jobId === 'string' ? record.jobId : undefined,
    attemptId: typeof record.attemptId === 'string' ? record.attemptId : undefined,
    deferUntil: typeof record.deferUntil === 'number' && Number.isFinite(record.deferUntil) ? record.deferUntil : undefined,
  }
}

export class TranslationCoordinator {
  // Serialize across queue.send() awaits as well as storage I/O. Storage input
  // gates alone do not prevent two requests entering during a network send.
  private serial: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly state: DurableObjectStateBinding,
    private readonly env: Env,
  ) {}

  fetch(request: Request): Promise<Response> {
    const result = this.serial.then(() => this.handle(request))
    this.serial = result.catch(() => {})
    return result
  }

  private async handleBudget(request: Request, action: string): Promise<Response> {
    const now = Date.now()
    const day = utcDayKey(now)
    const resetAt = nextUtcDayStartMs(now)
    const defaults = dailyAiBudgetLimits(this.env)
    const body = recordOf(await request.json().catch(() => null))
    const callLimit = typeof body?.callLimit === 'number' && body.callLimit >= 0 ? Math.floor(body.callLimit) : defaults.callLimit
    const tokenLimit = typeof body?.tokenLimit === 'number' && body.tokenLimit >= 0 ? Math.floor(body.tokenLimit) : defaults.tokenLimit
    const existing = await this.state.storage.get<DailyAiBudgetRecord>('dailyAiBudget')
    const current: DailyAiBudgetRecord = existing && existing.day === day ? existing : { day, calls: 0, tokens: 0 }

    if (action === '/budget/status') {
      return jsonResponse({
        allowed: (callLimit === 0 || current.calls < callLimit) && (tokenLimit === 0 || current.tokens < tokenLimit),
        day,
        calls: current.calls,
        tokens: current.tokens,
        callLimit,
        tokenLimit,
        resetAt,
      })
    }

    const tokens = typeof body?.tokens === 'number' && Number.isFinite(body.tokens) && body.tokens > 0 ? Math.ceil(body.tokens) : 1
    if ((callLimit > 0 && current.calls + 1 > callLimit) || (tokenLimit > 0 && current.tokens + tokens > tokenLimit)) {
      return jsonResponse({
        allowed: false,
        day,
        calls: current.calls,
        tokens: current.tokens,
        callLimit,
        tokenLimit,
        resetAt,
      })
    }

    const next: DailyAiBudgetRecord = {
      day,
      calls: current.calls + 1,
      tokens: current.tokens + tokens,
    }
    await this.state.storage.put('dailyAiBudget', next)
    return jsonResponse({
      allowed: true,
      day,
      calls: next.calls,
      tokens: next.tokens,
      callLimit,
      tokenLimit,
      resetAt,
    })
  }

  private async handle(request: Request): Promise<Response> {
    const action = new URL(request.url).pathname
    if (action === '/budget/status' && (request.method === 'GET' || request.method === 'POST')) {
      return this.handleBudget(request, action)
    }
    if (request.method !== 'POST') return jsonResponse({ ok: false }, 405)
    if (action === '/budget/consume') return this.handleBudget(request, action)
    const job = translationJobFromUnknown(await request.json().catch(() => null))
    if (!job) return jsonResponse({ ok: false, error: 'Invalid translation job' }, 400)
    const now = Date.now()
    const record = await this.state.storage.get<TranslationCoordinatorRecord>('pending')
    const live = record && record.pendingUntil > now
    const owns = record && job.jobId && record.jobId === job.jobId
    const leased = owns && job.attemptId && record.attemptId === job.attemptId

    if (action === '/claim') {
      // Migrate legacy backlog entries to one coordinated job. A modern record,
      // including a completion tombstone, makes all older messages obsolete.
      if (!job.jobId) {
        if (!live || !record.jobId) await this.enqueue(job)
        return jsonResponse({ claimed: false })
      }
      const deferredUntil = record?.deferredUntil
      if ((deferredUntil ?? 0) > now) {
        if (!owns) return jsonResponse({ claimed: false, obsolete: true })
        return jsonResponse({ claimed: false, deferredUntil })
      }
      if (!owns || record?.completed) return jsonResponse({ claimed: false, obsolete: !owns })
      if ((record.activeUntil ?? 0) > now) return jsonResponse({ claimed: false, busy: true })
      await this.state.storage.put('pending', {
        ...record,
        attemptId: job.attemptId,
        activeUntil: now + TRANSLATION_JOB_LEASE_MS,
        pendingUntil: now + TRANSLATION_COORDINATOR_PENDING_MS,
      })
      return jsonResponse({ claimed: true })
    }
    if (action === '/defer') {
      if (leased) {
        const deferUntil = Math.max(now + 60_000, job.deferUntil ?? nextUtcDayStartMs(now))
        await this.state.storage.put('pending', {
          ...record,
          attemptId: undefined,
          activeUntil: undefined,
          completed: false,
          deferredUntil: deferUntil,
          pendingUntil: deferUntil,
        })
      }
      return jsonResponse({ cleared: Boolean(leased) })
    }
    if (action === '/complete' || action === '/release' || action === '/failed') {
      if (leased) {
        await this.state.storage.put('pending', {
          ...record,
          attemptId: undefined,
          activeUntil: undefined,
          deferredUntil: undefined,
          completed: action !== '/release',
          pendingUntil: now + TRANSLATION_COORDINATOR_PENDING_MS,
        })
      }
      return jsonResponse({ cleared: Boolean(leased) })
    }
    if (action === '/continue') {
      if (!leased) return jsonResponse({ queued: false })
      return this.enqueue(job)
    }
    if (action === '/reschedule') {
      if (!job.jobId || !record || record.jobId !== job.jobId) {
        return jsonResponse({ queued: false, obsolete: !record || record.jobId !== job.jobId })
      }
      const deferUntilMs = Math.max(record.deferredUntil ?? 0, job.deferUntil ?? 0)
      const delaySeconds = deferUntilMs > now ? translationDeferRetryDelaySeconds(deferUntilMs, now) : undefined
      await sendTranslationJob(
        this.env,
        {
          url: record.url,
          locale: record.locale,
          cacheVersion: record.cacheVersion,
          reason: record.reason,
          sourceHash: record.sourceHash,
          priority: record.priority,
          jobId: record.jobId,
        },
        delaySeconds,
      )
      return jsonResponse({ queued: true })
    }
    if (action !== '/enqueue') return jsonResponse({ ok: false }, 404)
    if ((record?.deferredUntil ?? 0) > now) {
      return jsonResponse({ queued: false, coordinatorDeferred: true, deferredUntil: record?.deferredUntil })
    }
    if (live && !record.completed) {
      // Do not supersede an active writer. Requests can check the source again
      // after completion; queued work can be superseded or promoted immediately.
      if ((record.activeUntil ?? 0) > now) return jsonResponse({ queued: false, coordinatorBusy: true })
      if ((!job.sourceHash || record.sourceHash === job.sourceHash) && (record.priority || !job.priority)) {
        return jsonResponse({ queued: false, alreadyPending: true })
      }
    }
    return this.enqueue(job)
  }

  private async enqueue(job: TranslationJob): Promise<Response> {
    const nextJob = { ...job, jobId: crypto.randomUUID(), attemptId: undefined, deferUntil: undefined }
    const nextRecord: TranslationCoordinatorRecord = {
      ...nextJob,
      priority: job.priority === true,
      deferredUntil: undefined,
      pendingUntil: Date.now() + TRANSLATION_COORDINATOR_PENDING_MS,
    }
    // Dispatch before persisting (serialized via `this.serial`):
    // - 1 DO storage write on success (50% fewer write units than reserve-then-promote).
    // - 0 storage writes if queue dispatch fails or the DO terminates before send completes,
    //   so an unconfirmed dispatch can never strand a page behind a 97-hour lock.
    // - If the DO terminates after send and before put, the consumer's `/claim` sees `!owns`
    //   and drops the orphan message cleanly.
    await sendTranslationJob(this.env, nextJob)
    await this.state.storage.put('pending', nextRecord)
    return jsonResponse({ queued: true })
  }
}

export const __translationWorkerTest = {
  DEFAULT_MODEL,
  DEFAULT_DAILY_AI_CALL_LIMIT,
  DEFAULT_DAILY_AI_TOKEN_LIMIT,
  FRESH_MS,
  EDGE_CACHE_SECONDS,
  TRANSLATION_SOURCE_CHECK_SECONDS,
  TRANSLATION_COORDINATOR_DEFER_BACKOFF_SECONDS,
  MAX_AI_BATCH_CHARS,
  MAX_BATCH_ITEMS,
  budgetExhaustedCacheKey,
  knownDailyAiBudgetExhaustion,
  rememberDailyAiBudgetExhausted,
  isBudgetExceededError,
  pageR2MissKeyFor,
  memoryCacheKey,
  translateBatchWithMemory,
  pageMemoryName,
  clearIsolateTranslationMemory: () => isolateTranslationMemory.clear(),
  repairCachedSeoMetadata,
  serveTranslatedCachedPage,
  renewTranslatedPage,
  translationRetryDelay,
  translationDeferRetryDelaySeconds,
  translationQueueCanMessageRetry,
  TRANSLATION_QUEUE_MAX_DELIVERIES,
  TRANSLATION_QUEUE_MAX_RETRY_DELAY_SECONDS,
  isRateLimitError,
  shouldBypassTranslation,
  isSpeedBrainRulesPath,
  withResponseHeaders,
  keepsTranslationPlaceholders,
  hasStrayPlaceholder,
  hasUnexpectedScript,
  isUsableTranslatedSegment,
  translationMemoryKey,
  seedSitemapPathsForTest,
  untranslatablePageReason,
  eligibilityAwareSourceHash,
  sitemapLocs,
  TRANSLATION_MEMORY_VERSION,
  TRANSLATION_RENDER_VERSION,
  aiRequestOptions,
  parseKeyedTranslations,
  protectTranslationTokens,
  translationBatchJsonSchema,
  translationStyleGuide,
  TRANSLATION_CACHE_VERSION,
  applyFrenchArticleElision,
  polishTranslatedText,
  assertNavSegmentTranslationGuard,
  stabilizeNavGuardTranslations,
  assertRenderedNavLinkIntegrity,
  bodyTranslationStats,
  buildBatches,
  cacheKeyFor,
  sourceCheckKeyFor,
  translationStoreKey,
  collectRenderedNavLinks,
  collectSegments,
  decodeHtmlEntities,
  truncateSeoDescription,
  dedupeBatchForTranslation,
  expandDedupedBatchTranslations,
  guardTranslationLength,
  guardTranslatedBatchLengths,
  isNavGuardSegment,
  renderTranslatedHtml,
  expandShortMetaDescriptions,
  translationSourceHash,
  isCrawlerRequest,
  rewriteMetadataAndLinks,
  collectStructuredDataLabels,
  rewriteMetadataForEnglishCanonical,
  resolveTranslationContexts,
  syncExecutableScriptsFromEnglish,
  readDocumentTitle,
  collectTranslatableMetaFields,
  translationLengthViolation,
  translationWordCount,
  translationWordCountViolation,
  pickShortestWordCountCandidate,
}

// Web and translation deploy independently. Until web advertises the merged
// directory, send legacy visitors to the still-live English hub.
async function webHasAgentDirectory(env: Env, requestUrl: URL): Promise<boolean> {
  try {
    const hub = new URL('/agents/', requestUrl)
    const source = await fetchEnglishOrigin(new Request(hub, { method: 'HEAD' }), env, hub)
    return source.ok && source.headers.get(AGENT_DIRECTORY_HEADER) === 'mcp'
  } catch {
    return false
  }
}

async function localizedAliasResponse(env: Env, requestUrl: URL, locale: Locale, path: string, hash: string, isHead: boolean): Promise<Response> {
  const agentDirectory = path === '/mcp/'
  if (agentDirectory && !(await webHasAgentDirectory(env, requestUrl))) return temporaryEnglishRedirectResponse(requestUrl, isHead)
  const target = new URL(requestUrl)
  target.pathname = localizedPath(withTrailingSlash(path), locale)
  target.hash = hash
  return new Response(null, {
    status: 301,
    headers: {
      Location: `${target.pathname}${target.search}${target.hash}`,
      ...(agentDirectory ? { 'Cache-Control': CLIENT_NO_STORE } : {}),
    },
  })
}

const baseWorker = {
  async fetch(request: Request, env: Env, ctx?: WorkerExecutionContext): Promise<Response> {
    const requestUrl = new URL(request.url)
    if (env.TRANSLATION_TEST_MODE === '1' && requestUrl.pathname.startsWith(TRANSLATION_TEST_ROUTE_PREFIX)) {
      return trackAICrawler(request, await handleTranslationTestRequest(request, env, requestUrl), ctx)
    }

    if (isSpeedBrainRulesPath(requestUrl.pathname)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
      }
      return speedBrainRulesResponse(request.method === 'HEAD')
    }

    const locale = extractLocale(requestUrl.pathname)

    if (!locale) return trackAICrawler(request, await fetchEnglishOrigin(request, env, requestUrl), ctx)

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return trackAICrawler(request, await fetchEnglishOrigin(request, env, requestUrl), ctx)
    }

    if (shouldBypassTranslation(requestUrl.pathname)) {
      const originResponse = await fetchEnglishOrigin(request, env, requestUrl)
      if (isRedirect(originResponse)) {
        return trackAICrawler(request, withResponseHeaders(localizeRedirect(originResponse, requestUrl, locale), 'BYPASS', locale, request.method === 'HEAD'), ctx)
      }
      if (isHtmlResponse(originResponse)) {
        const headers = new Headers(originResponse.headers)
        applySpeedBrainOptOut(headers, locale)
        return trackAICrawler(
          request,
          new Response(request.method === 'HEAD' ? null : originResponse.body, {
            status: originResponse.status,
            statusText: originResponse.statusText,
            headers,
          }),
          ctx,
        )
      }
      return trackAICrawler(request, originResponse, ctx)
    }

    if (isGonePath(requestUrl.pathname)) {
      return trackAICrawler(request, await serveGonePathResponse(request, env, requestUrl, locale, ctx, request.method === 'HEAD'), ctx)
    }

    const englishPath = stripLocalePrefix(requestUrl.pathname)
    const { path, hash } = splitPathAndHash(rewriteRedirectPath(englishPath))
    if (withTrailingSlash(path) !== withTrailingSlash(englishPath)) {
      return trackAICrawler(request, await localizedAliasResponse(env, requestUrl, locale, path, hash, request.method === 'HEAD'), ctx)
    }

    try {
      return trackAICrawler(request, await serveTranslated(request, env, requestUrl, locale, ctx), ctx)
    } catch (error) {
      console.error('Translation worker failed', { pathname: requestUrl.pathname, locale, error: errorMessage(error) })
      return trackAICrawler(request, temporaryEnglishRedirectResponse(requestUrl, request.method === 'HEAD'), ctx)
    }
  },
  async queue(batch: MessageBatch<TranslationJob>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      if (message.body.cacheVersion !== TRANSLATION_CACHE_VERSION || !isSupportedLocale(message.body.locale)) continue
      const job = { ...message.body, attemptId: crypto.randomUUID() }
      try {
        const claim = await coordinatorAction(env, job, 'claim')
        if (claim.busy) {
          if (message.retry) message.retry({ delaySeconds: 1200 })
          else throw new Error('Translation job is already running')
          continue
        }
        if (!claim.claimed) {
          if (claim.deferredUntil) {
            if (claim.deferredUntil > Date.now()) {
              await scheduleTranslationQueueDeferral(env, job, message, claim.deferredUntil)
            } else {
              const reclaim = await coordinatorAction(env, job, 'claim')
              if (reclaim.claimed) {
                await processTranslationJob(job, env, message.attempts ?? 1)
              } else if (!reclaim.obsolete) {
                await coordinatorAction(env, { ...job, deferUntil: claim.deferredUntil }, 'reschedule').catch(() => {})
              }
            }
            continue
          }
          // Must run before obsolete jobs are dropped: a pre-deploy ?offer= job is unknown to its new coordinator.
          const rawJobUrl = new URL(job.url)
          if (Array.from(rawJobUrl.searchParams.keys()).some((key) => key.toLowerCase() === 'offer')) {
            // Pre-deploy queue jobs may still carry ?offer=..., which now hashes to a different
            // coordinator identity. Re-enqueue once under the canonical offer-stripped URL.
            await coordinateTranslationJob(env, {
              url: canonicalTranslationStoreUrl(rawJobUrl, job.locale),
              locale: job.locale,
              cacheVersion: job.cacheVersion,
              reason: job.reason === 'continue' ? 'miss' : job.reason,
              sourceHash: job.sourceHash,
              priority: job.priority,
            })
          }
          continue
        }
        await processTranslationJob(job, env, message.attempts ?? 1)
      } catch (error) {
        if (isBudgetExceededError(error)) {
          await coordinatorAction(env, { ...job, deferUntil: error.resetAt }, 'defer').catch(() => {})
          const delaySeconds = translationDeferRetryDelaySeconds(error.resetAt)
          console.warn('Daily Workers AI translation budget exceeded; deferring queue job until UTC reset', {
            messageId: message.id,
            pathname: logPathnameFromUrl(message.body.url),
            locale: message.body.locale,
            day: error.day,
            calls: error.calls,
            callLimit: error.callLimit,
            tokens: error.tokens,
            tokenLimit: error.tokenLimit,
            resetAt: new Date(error.resetAt).toISOString(),
            retryDelaySeconds: delaySeconds,
          })
          await scheduleTranslationQueueDeferral(env, job, message, error.resetAt)
          continue
        }
        const retryDelaySeconds = translationRetryDelay(error, message.attempts)
        if (translationQueueCanMessageRetry(message)) {
          await coordinatorAction(env, job, 'release').catch(() => {})
          console.error('Failed to process translated page queue job; retrying message', {
            messageId: message.id,
            pathname: logPathnameFromUrl(message.body.url),
            locale: message.body.locale,
            reason: message.body.reason,
            priority: message.body.priority === true,
            cacheVersion: message.body.cacheVersion,
            attempts: message.attempts,
            retryDelaySeconds,
            error: errorMessage(error),
          })
          message.retry!({ delaySeconds: retryDelaySeconds })
          continue
        }
        await coordinatorAction(env, job, 'failed').catch(() => {})
        console.error('Failed to process translated page queue job; marking failed', {
          messageId: message.id,
          pathname: logPathnameFromUrl(message.body.url),
          locale: message.body.locale,
          reason: message.body.reason,
          priority: message.body.priority === true,
          cacheVersion: message.body.cacheVersion,
          attempts: message.attempts,
          retryDelaySeconds,
          error: errorMessage(error),
        })
        throw error
      }
    }
  },
}

export default {
  ...baseWorker,
  async fetch(request: Request, env: Env, ctx?: WorkerExecutionContext): Promise<Response> {
    // Localized landings (cache hits included) apply pricing experiment assignment, offer copy stripping, and affiliate clicks here;
    // origin refreshes carry X-Capgo-Translation-Origin so personalized HTML never enters the shared R2 cache.
    const localized = withDevHostNoindex(request, await baseWorker.fetch(request, env, ctx))
    const withPricing = await withPricingExperiment(request, localized, env, ctx)
    const withOffer = withOfferCopy(request, withPricing)
    return withAffonsoClick(request, withOffer, env)
  },
}
