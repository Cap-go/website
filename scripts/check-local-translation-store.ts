// Exercise both Vite dev servers against the translation Worker's local Wrangler bucket.
// Only run on an ephemeral runner, after the deployment dry run.
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { resolve } from 'node:path'
import { translationReadinessManifestKey } from '../apps/shared/translationReadiness'

if (process.env.CI !== 'true') throw new Error('Run on a disposable CI checkout only')
const app = process.argv[2]
if (app !== 'web' && app !== 'docs') throw new Error('Expected web or docs')
const port = app === 'web' ? 5181 : 5182
const path = (app === 'web' ? '/' : '/docs/') + 'translation-check-' + crypto.randomUUID() + '/'
const fixture = resolve('apps', app, 'dist' + path)
const localUrl = new URL(path, 'http://127.0.0.1')
localUrl.port = String(port)
// Match the URL seen by the Worker after the Host override, solely for the R2 key.
const workerHost = 'capgo.app'
const manifestUrl = new URL(localUrl)
manifestUrl.hostname = workerHost
manifestUrl.port = ''
const key = await translationReadinessManifestKey(manifestUrl)
const config = Bun.JSONC.parse(await Bun.file('apps/translation-worker/wrangler.jsonc').text()) as { r2_buckets: { binding: string; bucket_name: string }[] }
const bucket = config.r2_buckets.find((entry) => entry.binding === 'TRANSLATION_STORE')?.bucket_name
if (!bucket) throw new Error('Missing translation bucket')
const vite = spawn(
  resolve('node_modules/.bin/vite'),
  ['--config', '../shared/worker.vite.config.ts', '--mode', 'production', '--host', localUrl.hostname, '--port', localUrl.port, '--strictPort'],
  {
    cwd: 'apps/' + app,
    env: { ...process.env, __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: workerHost },
    stdio: 'inherit',
  },
)
try {
  mkdirSync(fixture, { recursive: true })
  writeFileSync(fixture + '/index.html', '<!doctype html><html><head></head><body>Translation check</body></html>')
  const result = spawnSync(resolve('node_modules/.bin/wrangler'), ['r2', 'object', 'put', bucket + '/' + key, '--local', '--pipe'], {
    cwd: 'apps/translation-worker',
    timeout: 30000,
    input: JSON.stringify({ locales: ['fr'], updatedAt: Date.now() }),
  })
  if (result.status !== 0) throw result.error ?? new Error(result.stderr.toString())
  const html = await requestFixture(60)
  if (!html.includes('hreflang="fr"')) throw new Error(app + ' did not read the local translation manifest')
} finally {
  if (vite.exitCode === null && vite.signalCode === null) {
    const stopped = once(vite, 'exit')
    vite.kill()
    await stopped
  }
  rmSync(fixture, { recursive: true, force: true })
}

// Retry connection refusal only while Vite starts. HTTP failures must fail the check immediately.
async function requestFixture(retries: number): Promise<string> {
  if (vite.exitCode !== null || vite.signalCode !== null) throw new Error('Vite exited before the check')
  try {
    return await new Promise<string>((accept, reject) => {
      get(localUrl, { headers: { Host: workerHost }, signal: AbortSignal.timeout(15000) }, (response) => {
        if (response.statusCode !== 200) {
          response.resume()
          reject(new Error('Unexpected status ' + response.statusCode))
          return
        }
        let body = ''
        response.setEncoding('utf8')
        response.on('data', (chunk) => (body += chunk))
        response.on('error', reject)
        response.on('end', () => accept(body))
      }).on('error', reject)
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ECONNREFUSED' || retries === 0) throw error
    await Bun.sleep(250)
    return requestFixture(retries - 1)
  }
}
