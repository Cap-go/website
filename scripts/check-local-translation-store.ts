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
function startWorker(script: string, ...args: string[]) {
  return spawn(process.execPath, ['run', 'dev:' + script, ...args], {
    cwd: 'apps/translation-worker',
    detached: true,
    stdio: 'inherit',
  })
}
const vite = startWorker(app, '--host', localUrl.hostname, '--strictPort')
const servers = [vite]
try {
  mkdirSync(fixture, { recursive: true })
  writeFileSync(fixture + '/index.html', '<!doctype html><html><head></head><body>Translation check</body></html>')
  const result = spawnSync(resolve('node_modules/.bin/wrangler'), ['r2', 'object', 'put', bucket + '/' + key, '--local', '--pipe'], {
    cwd: 'apps/translation-worker',
    timeout: 30000,
    input: JSON.stringify({ locales: ['fr'], updatedAt: Date.now() }),
  })
  if (result.status !== 0) throw result.error ?? new Error(result.stderr.toString())
  const direct = await requestFixture(localUrl, 60)
  if (!direct.includes('hreflang="fr"')) throw new Error(app + ' did not read the local translation manifest')
  // Go through Wrangler so the check exercises the WEB / DOCS service binding too.
  const translationUrl = new URL(localUrl)
  translationUrl.port = '8796'
  servers.push(startWorker('translation', '--local', '--ip', localUrl.hostname, '--port', translationUrl.port))
  const html = await requestFixture(translationUrl, 60)
  if (!html.includes('Translation check')) throw new Error('Translation Worker did not reach ' + app)
} finally {
  // Each Bun script starts descendants. Stop the entire process group on the CI runner.
  await Promise.all(servers.map(async (server) => {
    if (!server.pid || server.exitCode !== null || server.signalCode !== null) return
    const stopped = once(server, 'exit')
    process.kill(-server.pid, 'SIGTERM')
    await stopped
  }))
  rmSync(fixture, { recursive: true, force: true })
}

// Retry connection refusal only while the dev servers start. HTTP failures must fail the check immediately.
async function requestFixture(url: URL, retries: number): Promise<string> {
  if (servers.some(server => server.exitCode !== null || server.signalCode !== null)) throw new Error('Dev server exited before the check')
  try {
    return await new Promise<string>((accept, reject) => {
      get(url, { headers: { Host: workerHost }, signal: AbortSignal.timeout(15000) }, (response) => {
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
    return requestFixture(url, retries - 1)
  }
}
