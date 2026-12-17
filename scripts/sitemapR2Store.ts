import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import type {
  TranslationStoreObject,
  TranslationStorePutOptions,
  TranslationStoreReader,
} from '../apps/shared/translationReadiness'
import {
  PERSISTED_SITEMAP_METADATA_BUILD_ID,
  PERSISTED_SITEMAP_METADATA_SHA,
  PERSISTED_SITEMAP_METADATA_WRITTEN_AT,
} from '../apps/shared/sitemapPersistence'
import translationConfig from '../apps/translation-worker/cloudflare.config'

const WRANGLER_CWD = resolve('apps/translation-worker')
const WRANGLER_BIN = resolve('node_modules/.bin/wrangler')
const R2_GET_MAX_BYTES = 16 * 1024 * 1024
const WRANGLER_R2_GET_TIMEOUT_MS = 90_000
const WRANGLER_R2_PUT_TIMEOUT_MS = 120_000
const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4'

function productionBucketName(): string {
  return translationConfig({ mode: 'production', isPreview: false }).worker.env.TRANSLATION_STORE.name
}

function r2ObjectUrl(accountId: string, bucket: string, key: string): string {
  const encodedKey = key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `${CLOUDFLARE_API_BASE}/accounts/${accountId}/r2/buckets/${bucket}/objects/${encodedKey}`
}

function customMetadataFromResponseHeaders(headers: Headers): Record<string, string> | undefined {
  const meta: Record<string, string> = {}
  for (const [name, value] of headers) {
    const lower = name.toLowerCase()
    if (!lower.startsWith('x-amz-meta-')) continue
    const suffix = lower.slice('x-amz-meta-'.length)
    if (suffix === 'contentsha256') meta[PERSISTED_SITEMAP_METADATA_SHA] = value
    else if (suffix === 'writtenatms') meta[PERSISTED_SITEMAP_METADATA_WRITTEN_AT] = value
    else if (suffix === 'workerbuildid') meta[PERSISTED_SITEMAP_METADATA_BUILD_ID] = value
    else meta[suffix] = value
  }
  return Object.keys(meta).length > 0 ? meta : undefined
}

function putHeadersFromOptions(options?: TranslationStorePutOptions): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/xml; charset=utf-8' }
  const metadata = options?.customMetadata
  if (!metadata) return headers
  for (const [field, value] of Object.entries(metadata)) {
    headers[`x-amz-meta-${field}`] = value
  }
  return headers
}

async function cloudflareR2Get(
  accountId: string,
  token: string,
  bucket: string,
  key: string,
): Promise<TranslationStoreObject | null> {
  const response = await fetch(r2ObjectUrl(accountId, bucket, key), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(WRANGLER_R2_GET_TIMEOUT_MS),
  })
  if (response.status === 404) return null
  if (!response.ok) {
    const body = await response.text()
    throw new Error(body || `R2 get failed for ${key} (HTTP ${response.status})`)
  }
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length > R2_GET_MAX_BYTES) {
    throw new Error(`R2 get exceeded ${R2_GET_MAX_BYTES} bytes for ${key}`)
  }
  if (buffer.length === 0) return null
  const body = buffer.toString('utf8')
  const customMetadata = customMetadataFromResponseHeaders(response.headers)
  const etag = response.headers.get('etag') ?? undefined
  return {
    text: () => Promise.resolve(body),
    etag,
    customMetadata,
  }
}

async function cloudflareR2Put(
  accountId: string,
  token: string,
  bucket: string,
  key: string,
  value: string,
  options?: TranslationStorePutOptions,
): Promise<void> {
  const response = await fetch(r2ObjectUrl(accountId, bucket, key), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      ...putHeadersFromOptions(options),
    },
    body: value,
    signal: AbortSignal.timeout(WRANGLER_R2_PUT_TIMEOUT_MS),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(body || `R2 put failed for ${key} (HTTP ${response.status})`)
  }
}

async function wranglerR2Put(bucket: string, key: string, value: string): Promise<void> {
  const result = await new Promise<{ status: number | null; stderr: Buffer }>((resolvePromise, reject) => {
    const child = spawn(WRANGLER_BIN, ['r2', 'object', 'put', `${bucket}/${key}`, '--remote', '--pipe'], {
      cwd: WRANGLER_CWD,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    const timeout = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`wrangler r2 put timed out after ${WRANGLER_R2_PUT_TIMEOUT_MS}ms for ${key}`))
    }, WRANGLER_R2_PUT_TIMEOUT_MS)
    const stderrChunks: Buffer[] = []
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))
    child.on('error', reject)
    child.stdin.write(value)
    child.stdin.end()
    child.on('close', (status) => {
      clearTimeout(timeout)
      resolvePromise({ status, stderr: Buffer.concat(stderrChunks) })
    })
  })
  if (result.status !== 0) {
    throw new Error(result.stderr.toString() || `wrangler r2 put failed for ${key}`)
  }
}

export function createNodeTranslationStoreFromEnv(): TranslationStoreReader | undefined {
  if (process.env.SITEMAP_SKIP_TRANSLATION_STORE === '1') return undefined
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim()
  if (!accountId || !token) return undefined

  const bucket = process.env.CAPGO_TRANSLATION_BUCKET?.trim() || productionBucketName()
  process.env.CLOUDFLARE_ACCOUNT_ID = accountId
  process.env.CLOUDFLARE_API_TOKEN = token

  return {
    get(key: string) {
      return cloudflareR2Get(accountId, token, bucket, key)
    },
    put(key: string, value: string, putOptions?: TranslationStorePutOptions) {
      if (putOptions?.customMetadata) {
        return cloudflareR2Put(accountId, token, bucket, key, value, putOptions)
      }
      return wranglerR2Put(bucket, key, value)
    },
  }
}