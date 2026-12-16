import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import type { TranslationStoreObject, TranslationStoreReader } from '../apps/shared/translationReadiness'
import translationConfig from '../apps/translation-worker/cloudflare.config'

const WRANGLER_CWD = resolve('apps/translation-worker')
const WRANGLER_BIN = resolve('node_modules/.bin/wrangler')
const R2_GET_MAX_BYTES = 16 * 1024 * 1024
const WRANGLER_R2_GET_TIMEOUT_MS = 90_000
const WRANGLER_R2_PUT_TIMEOUT_MS = 120_000

function productionBucketName(): string {
  return translationConfig({ mode: 'production', isPreview: false }).worker.env.TRANSLATION_STORE.name
}

async function wranglerR2Get(bucket: string, key: string): Promise<TranslationStoreObject | null> {
  const result = await new Promise<{ status: number | null; stdout: Buffer; stderr: Buffer }>((resolvePromise, reject) => {
    const child = spawn(WRANGLER_BIN, ['r2', 'object', 'get', `${bucket}/${key}`, '--remote', '--pipe'], {
      cwd: WRANGLER_CWD,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const timeout = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`wrangler r2 get timed out after ${WRANGLER_R2_GET_TIMEOUT_MS}ms for ${key}`))
    }, WRANGLER_R2_GET_TIMEOUT_MS)
    const stdoutChunks: Buffer[] = []
    const stderrChunks: Buffer[] = []
    let stdoutBytes = 0
    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length
      if (stdoutBytes > R2_GET_MAX_BYTES) {
        child.kill()
        reject(new Error(`wrangler r2 get exceeded ${R2_GET_MAX_BYTES} bytes for ${key}`))
        return
      }
      stdoutChunks.push(chunk)
    })
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))
    child.on('error', reject)
    child.on('close', (status) => {
      clearTimeout(timeout)
      resolvePromise({ status, stdout: Buffer.concat(stdoutChunks), stderr: Buffer.concat(stderrChunks) })
    })
  })
  if (result.status === 0 && result.stdout.length > 0) {
    const body = result.stdout.toString('utf8')
    return {
      text: () => Promise.resolve(body),
    }
  }
  const stderr = result.stderr.toString()
  if (/not found|does not exist|NoSuchKey/i.test(stderr) || (result.status !== 0 && result.stdout.length === 0 && !stderr.trim())) {
    return null
  }
  throw new Error(stderr || `wrangler r2 get failed for ${key} (exit ${result.status})`)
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
      return wranglerR2Get(bucket, key)
    },
    put(key: string, value: string) {
      return wranglerR2Put(bucket, key, value)
    },
  }
}