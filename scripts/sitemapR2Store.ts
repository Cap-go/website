import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import type { TranslationStoreObject, TranslationStoreReader } from '../apps/shared/translationReadiness'
import translationConfig from '../apps/translation-worker/cloudflare.config'

function productionBucketName(): string {
  return translationConfig({ mode: 'production', isPreview: false }).worker.env.TRANSLATION_STORE.name
}

function wranglerR2Get(bucket: string, key: string): TranslationStoreObject | null {
  const wrangler = resolve('node_modules/.bin/wrangler')
  const result = spawnSync(wrangler, ['r2', 'object', 'get', `${bucket}/${key}`, '--remote', '--pipe'], {
    cwd: resolve('apps/translation-worker'),
    encoding: 'buffer',
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.status !== 0 || !result.stdout?.length) return null
  const body = result.stdout.toString('utf8')
  return {
    text: async () => body,
  }
}

export async function createNodeTranslationStoreFromEnv(): Promise<TranslationStoreReader | undefined> {
  if (process.env.SITEMAP_SKIP_TRANSLATION_STORE === '1') return undefined
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim()
  if (!accountId || !token) return undefined

  const bucket = process.env.CAPGO_TRANSLATION_BUCKET?.trim() || productionBucketName()
  process.env.CLOUDFLARE_ACCOUNT_ID = accountId
  process.env.CLOUDFLARE_API_TOKEN = token

  return {
    get(key: string) {
      return Promise.resolve(wranglerR2Get(bucket, key))
    },
    put(key: string, value: string) {
      const wrangler = resolve('node_modules/.bin/wrangler')
      const result = spawnSync(wrangler, ['r2', 'object', 'put', `${bucket}/${key}`, '--remote', '--pipe'], {
        cwd: resolve('apps/translation-worker'),
        input: value,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      })
      if (result.status !== 0) {
        throw new Error(result.stderr?.toString() || `wrangler r2 put failed for ${key}`)
      }
      return Promise.resolve()
    },
  }
}