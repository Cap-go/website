import { OAUTH_AUTHORIZATION_SERVER_UPSTREAM_URLS, OAUTH_ISSUER } from '../../../shared/agentDiscovery'
import { cachedJsonResponse } from './cached-json'
import type { BackgroundContext } from './types'
import { WELL_KNOWN_CORS_HEADERS, wellKnownMethodGuard } from './well-known'

export const OAUTH_AUTHORIZATION_SERVER_PATH = '/.well-known/oauth-authorization-server'
const METADATA_TTL_SECONDS = 3600

/**
 * capgo.app is the OAuth issuer of the hosted MCP server, so RFC 8414 requires its metadata here.
 * The API generates it (MCP_OAUTH_ISSUER); only metadata naming this issuer is served.
 */
export async function loadAuthorizationServerMetadata(fetchImpl: typeof fetch = fetch): Promise<Record<string, unknown>> {
  const failures: string[] = []
  for (const url of OAUTH_AUTHORIZATION_SERVER_UPSTREAM_URLS) {
    try {
      const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) })
      if (!response.ok) {
        failures.push(`${url} returned ${response.status}`)
        continue
      }
      const metadata: unknown = await response.json()
      if (metadata && typeof metadata === 'object' && !Array.isArray(metadata) && (metadata as Record<string, unknown>).issuer === OAUTH_ISSUER) {
        return metadata as Record<string, unknown>
      }
      const issuer = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? String((metadata as Record<string, unknown>).issuer) : 'invalid payload'
      failures.push(`${url} has issuer ${issuer}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      failures.push(`${url} failed (${message})`)
    }
  }
  throw new Error(`No authorization server metadata for ${OAUTH_ISSUER}: ${failures.join('; ')}`)
}

export async function handleAuthorizationServerMetadataRequest(request: Request, ctx?: BackgroundContext): Promise<Response> {
  const guard = wellKnownMethodGuard(request)
  if (guard) return guard
  const response = await cachedJsonResponse(
    request,
    OAUTH_AUTHORIZATION_SERVER_PATH,
    METADATA_TTL_SECONDS,
    () => loadAuthorizationServerMetadata(),
    'OAuth authorization server metadata is temporarily unavailable',
    ctx,
  )
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(WELL_KNOWN_CORS_HEADERS)) headers.set(name, value)
  return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers })
}
