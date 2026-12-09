import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

function parseJsonc(content) {
  const withoutComments = content.replace(/^\s*\/\/.*$/gm, '')
  const withoutTrailingCommas = withoutComments.replace(/,\s*([}\]])/g, '$1')
  return JSON.parse(withoutTrailingCommas)
}

function globToRegExp(rule) {
  const escaped = rule
    .split('*')
    .map((part) => part.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${escaped}$`)
}

function routesToUserWorker(rules, pathname) {
  const assetWorkerRules = rules.filter((rule) => rule.startsWith('!/')).map((rule) => rule.slice(1))
  const userWorkerRules = rules.filter((rule) => rule.startsWith('/'))
  if (assetWorkerRules.some((rule) => globToRegExp(rule).test(pathname))) return false
  return userWorkerRules.some((rule) => globToRegExp(rule).test(pathname))
}

describe('capgo-website wrangler run_worker_first static routing', () => {
  const config = parseJsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'))
  const rules = config.assets.run_worker_first

  test('routes every Worker-managed path through the Worker', () => {
    expect(Array.isArray(rules)).toBe(true)
    for (const workerPath of [
      '/',
      '/index.html',
      '/pricing/',
      '/blog/capacitor-live-updates/',
      '/blog/capacitor-live-updates/app.js',
      '/blog/capacitor-live-updates/missing.png',
      '/de/blog/capacitor-live-updates/missing.webp',
      '/plugins/tailwind-capacitor/demo/',
      '/plugins/tailwind-capacitor/demo/shell/',
      '/agents/',
      '/affiliate/',
      '/brand/',
      '/app-store-refusal-horror-story/',
      '/_astro/global.css',
      '/_astro/global.abc123.css',
      '/channel-videos/demo.mp4',
      '/readme-banner.svg',
      '/api/tools/ios-udid-finder/profile',
      '/mcp',
      '/mcp/',
      '/openapi.json',
      '/.well-known/mcp.json',
      '/.well-known/mta-sts.txt',
      '/agent/identity',
      '/oauth2/token',
      '/sponsors.json',
      '/status.json',
      '/live-update-metrics.json',
      '/builder-metrics.json',
      '/builder-variants.json',
      '/github-releases.json',
      '/sitemap.xml',
      '/robots.txt',
      '/plugins.md',
      '/plugins.json',
    ]) {
      expect(routesToUserWorker(rules, workerPath)).toBe(true)
    }
  })

  test('bypasses the Worker for pure immutable static assets', () => {
    for (const assetPath of [
      '/_astro/hoisted.abc123.js',
      '/_astro/chunk.abc123.mjs',
      '/_astro/icon.abc123.svg',
      '/_astro/hero.abc123.webp',
      '/icons/android.svg',
      '/agents/claude.svg',
      '/app-store-refusal-horror-story/diagram.svg',
      '/brand/logo.svg',
      '/favicon.svg',
      '/favicon.ico',
      '/apple-touch-icon.png',
      '/site.webmanifest',
      '/capgo_logo.webp',
      '/blog-images/hero.webp',
      '/avatars/founder.webp',
      '/fonts/inter.woff2',
      '/fonts/inter.woff',
    ]) {
      expect(routesToUserWorker(rules, assetPath)).toBe(false)
    }
  })

  test('preserves non-production noindex headers for bypassed assets', () => {
    expect(config.env.development.assets.run_worker_first).toBe(true)
    const headersFile = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
    expect(headersFile).toContain('https://:version.:subdomain.workers.dev/*\n  X-Robots-Tag: noindex, nofollow')
    expect(headersFile).toContain('https://development.capgo.app/*\n  X-Robots-Tag: noindex, nofollow')
  })
})
