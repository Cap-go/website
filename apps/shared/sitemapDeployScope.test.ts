import { expect, test } from 'bun:test'
import {
  persistedExpandedSitemapObjectKey,
  resolveSitemapBuildId,
  resolveSitemapDeployScope,
  resolveSitemapEnvironmentId,
  sanitizeSitemapScopeSegment,
} from './sitemapDeployScope'

test('persisted object keys isolate prod, dev, and preview environments', () => {
  const prod = persistedExpandedSitemapObjectKey({ environmentId: 'prod', buildId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })
  const dev = persistedExpandedSitemapObjectKey({ environmentId: 'dev', buildId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })
  const preview = persistedExpandedSitemapObjectKey({ environmentId: 'preview/pr-42', buildId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })
  expect(prod).not.toBe(dev)
  expect(dev).not.toBe(preview)
  expect(preview).toContain('/env/preview/pr-42/')
})

test('resolveSitemapEnvironmentId maps hosts and honors configured scope env', () => {
  expect(resolveSitemapEnvironmentId('capgo.app')).toBe('prod')
  expect(resolveSitemapEnvironmentId('development.capgo.app')).toBe('dev')
  expect(resolveSitemapEnvironmentId('pr-1659-capgo-website.digitalshift-ee.workers.dev')).toBe('preview/pr-1659')
  expect(resolveSitemapEnvironmentId('capgo.app', 'preview/pr-9')).toBe('preview/pr-9')
})

test('resolveSitemapBuildId prefers worker version metadata uuid', () => {
  expect(resolveSitemapBuildId({ id: 'A1B2C3D4-E5F6-7890-ABCD-EF1234567890' })).toBe('a1b2c3d4-e5f6-7890-abcd-ef1234567890')
  expect(resolveSitemapBuildId(undefined, 'fallback')).toBe('fallback')
})

test('resolveSitemapDeployScope combines configured env and version metadata', () => {
  const scope = resolveSitemapDeployScope(new Request('https://capgo.app/sitemap-0.xml'), {
    SITEMAP_SCOPE_ENV: 'prod',
    WORKER_VERSION_METADATA: { id: '11111111-2222-3333-4444-555555555555' },
  })
  expect(scope).toEqual({ environmentId: 'prod', buildId: '11111111-2222-3333-4444-555555555555' })
})

test('sanitizeSitemapScopeSegment rejects empty input', () => {
  expect(() => sanitizeSitemapScopeSegment('   ')).toThrow()
})