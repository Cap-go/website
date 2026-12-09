import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import worker, { resolveDocsRedirect } from './index'

function parseJsonc(content: string): Record<string, any> {
  const withoutComments = content.replace(/^\s*\/\/.*$/gm, '')
  const withoutTrailingCommas = withoutComments.replace(/,\s*([}\]])/g, '$1')
  return JSON.parse(withoutTrailingCommas)
}

function globToRegExp(rule: string): RegExp {
  const escaped = rule
    .split('*')
    .map((part) => part.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${escaped}$`)
}

function routesToUserWorker(rules: string[], pathname: string): boolean {
  const assetWorkerRules = rules.filter((rule) => rule.startsWith('!/')).map((rule) => rule.slice(1))
  const userWorkerRules = rules.filter((rule) => rule.startsWith('/'))
  if (assetWorkerRules.some((rule) => globToRegExp(rule).test(pathname))) return false
  return userWorkerRules.some((rule) => globToRegExp(rule).test(pathname))
}

describe('docs worker SEO & redirects', () => {
  test('resolveDocsRedirect normalizes trailing slashes, casing, and percent-encoding without chains', () => {
    expect(resolveDocsRedirect('/docs/cli/reference')).toEqual({ destination: '/docs/cli/commands/', status: 301 })
    expect(resolveDocsRedirect('/docs/cli/reference/')).toEqual({ destination: '/docs/cli/commands/', status: 301 })
    expect(resolveDocsRedirect('/docs/plugin/self-hosted/contributing')).toEqual({ destination: '/docs/plugins/updater/local-dev/contributing/', status: 301 })
    expect(resolveDocsRedirect('/docs/plugin/cloud-mode/getting-started')).toEqual({ destination: '/docs/getting-started/quickstart/', status: 301 })
    expect(resolveDocsRedirect('/docs/getting-started')).toEqual({ destination: '/docs/getting-started/quickstart/', status: 301 })
    expect(resolveDocsRedirect('/docs/CLI/Referencia/Aplicaci%c3%b3n')).toEqual({ destination: '/docs/cli/reference/app/', status: 301 })
    expect(resolveDocsRedirect('/docs/Plugins/accelerometer')).toEqual({ destination: '/docs/plugins/accelerometer/', status: 301 })
    expect(resolveDocsRedirect('/docs/plugins/accelerometer/')).toBeNull()
    expect(resolveDocsRedirect('/sitemap-docs-0.xml/')).toEqual({ destination: '/sitemap-docs-0.xml', status: 301 })
    expect(resolveDocsRedirect('/sitemap-docs-0.xml')).toBeNull()
    expect(resolveDocsRedirect('/docs/cli/cloud-build/android')).toEqual({ destination: '/docs/builder/android/', status: 301 })
    expect(resolveDocsRedirect('/docs/v3/plugin-api')).toEqual({ destination: '/docs/plugins/updater/api/', status: 301 })
  })

  test('upgrades Cloudflare Assets 307 trailing-slash redirects to 301', async () => {
    const env = {
      ASSETS: {
        fetch: async () => new Response(null, { status: 307, headers: { Location: '/docs/cli/' } }),
      },
    }
    const res = await worker.fetch(new Request('https://capgo.app/docs/cli'), env)
    expect(res.status).toBe(301)
    expect(res.headers.get('Location')).toBe('https://capgo.app/docs/cli/')
  })

  test('adds X-Robots-Tag: noindex to /_llms-txt/* and keeps HEAD/GET headers consistent on /llms.txt', async () => {
    const env = {
      ASSETS: {
        fetch: async (input: RequestInfo | URL) => {
          const pathname = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url).pathname
          if (pathname === '/_llms-txt/capgo-cli.txt') {
            return new Response('cli docs', { status: 200, headers: { 'Content-Type': 'text/plain' } })
          }
          if (pathname === '/llms.txt') {
            return new Response('# Capgo Docs\n', {
              status: 200,
              headers: { 'Content-Type': 'text/plain', 'Content-Length': '13', ETag: '"raw"' },
            })
          }
          return new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } })
        },
      },
    }

    const customSet = await worker.fetch(new Request('https://capgo.app/_llms-txt/capgo-cli.txt'), env)
    expect(customSet.status).toBe(200)
    expect(customSet.headers.get('X-Robots-Tag')).toBe('noindex')

    const headLlms = await worker.fetch(new Request('https://capgo.app/llms.txt', { method: 'HEAD' }), env)
    expect(headLlms.status).toBe(200)
    expect(headLlms.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(headLlms.headers.get('ETag')).toBeNull()
    expect(headLlms.headers.get('Content-Length')).toBeNull()

    const notFound = await worker.fetch(new Request('https://capgo.app/docs/does-not-exist/'), env)
    expect(notFound.status).toBe(404)
    expect(notFound.headers.get('X-Robots-Tag')).toBe('noindex, follow')
    expect(notFound.headers.get('Cache-Control')).toBe('no-store')
  })

  test('wrangler run_worker_first bypasses the Worker for pure hashed assets while keeping worker-managed routes', () => {
    const config = parseJsonc(readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8'))
    const rules = config.assets.run_worker_first as string[]
    expect(Array.isArray(rules)).toBe(true)

    // Must still run through the Worker:
    for (const workerPath of [
      '/docs/',
      '/docs/getting-started/quickstart/',
      '/docs/cli',
      '/llms.txt',
      '/llms-full.txt',
      '/llms-small.txt',
      '/_llms-txt/capgo-cli.txt',
      '/sitemap-docs-0.xml',
      '/sitemap-docs-0.xml/',
      '/_docs/capgo_logo.abc123.webp',
    ]) {
      expect(routesToUserWorker(rules, workerPath)).toBe(true)
    }

    // Pure immutable hashed assets bypass the Worker:
    for (const assetPath of ['/_docs/hoisted.abc123.js', '/_docs/chunk.abc123.mjs', '/_docs/docs.abc123.css', '/_docs/inter.woff2', '/_docs/diagram.svg', '/_docs/hero.png']) {
      expect(routesToUserWorker(rules, assetPath)).toBe(false)
    }

    // Development keeps Worker-first so withDevHostNoindex applies X-Robots-Tag: noindex, nofollow.
    expect(config.env.development.assets.run_worker_first).toBe(true)
  })
})
