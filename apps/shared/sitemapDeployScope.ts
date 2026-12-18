import { TRANSLATION_CACHE_VERSION } from './translationReadiness'

export type SitemapDeployScope = {
  environmentId: string
  buildId: string
}

export function sanitizeSitemapScopeSegment(segment: string): string {
  const trimmed = segment.trim()
  if (!trimmed) throw new Error('empty sitemap scope segment')
  const safe = trimmed.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '')
  if (!safe) throw new Error('invalid sitemap scope segment')
  return safe.slice(0, 120)
}

function sanitizeSitemapEnvironmentId(environmentId: string): string {
  return environmentId
    .split('/')
    .filter(Boolean)
    .map((segment) => sanitizeSitemapScopeSegment(segment))
    .join('/')
}

export function persistedExpandedSitemapObjectKey(scope: SitemapDeployScope): string {
  const environmentId = sanitizeSitemapEnvironmentId(scope.environmentId)
  const buildId = sanitizeSitemapScopeSegment(scope.buildId)
  return `sitemap/${TRANSLATION_CACHE_VERSION}/env/${environmentId}/build/${buildId}/sitemap-0-expanded.xml`
}

const PRODUCTION_HOSTS = new Set(['capgo.app', 'www.capgo.app', 'mta-sts.capgo.app', 'mta-sts.usecapgo.com'])

/** @deprecated Use `persistedExpandedSitemapObjectKey` with an explicit deploy scope. */
export const LEGACY_PERSISTED_EXPANDED_SITEMAP_KEY = `sitemap/${TRANSLATION_CACHE_VERSION}/sitemap-0-expanded.xml`

export function resolveSitemapEnvironmentId(hostname: string, configuredScopeEnv?: string): string {
  const configured = configuredScopeEnv?.trim()
  if (configured) return configured
  const host = hostname.toLowerCase()
  if (PRODUCTION_HOSTS.has(host)) return 'prod'
  if (host === 'development.capgo.app') return 'dev'
  const prPrefix = host.match(/^(pr-\d+)-/i)
  if (prPrefix) return `preview/${prPrefix[1].toLowerCase()}`
  if (host.endsWith('.workers.dev')) return `preview/${sanitizeSitemapScopeSegment(host.split('.')[0] ?? host)}`
  return `host/${sanitizeSitemapScopeSegment(host)}`
}

type VersionMetadataBinding = { id: string }

export function resolveSitemapBuildId(versionMetadata?: VersionMetadataBinding | null, fallback = 'local'): string {
  const id = versionMetadata?.id?.trim()
  if (id && /^[0-9a-f-]{36}$/i.test(id)) return id.toLowerCase()
  return sanitizeSitemapScopeSegment(fallback)
}

export type SitemapDeployScopeEnv = {
  SITEMAP_SCOPE_ENV?: string
  WORKER_VERSION_METADATA?: VersionMetadataBinding
}

export function resolveSitemapDeployScope(request: Request, env: SitemapDeployScopeEnv): SitemapDeployScope {
  return {
    environmentId: resolveSitemapEnvironmentId(new URL(request.url).hostname, env.SITEMAP_SCOPE_ENV),
    buildId: resolveSitemapBuildId(env.WORKER_VERSION_METADATA),
  }
}

export function sitemapEdgeCacheRequest(scope: SitemapDeployScope): Request {
  const environmentId = sanitizeSitemapEnvironmentId(scope.environmentId)
  const buildId = sanitizeSitemapScopeSegment(scope.buildId)
  return new Request(`https://capgo.app/__capgo-sitemap/v1/${environmentId}/${buildId}/sitemap-0.xml`, { method: 'GET' })
}