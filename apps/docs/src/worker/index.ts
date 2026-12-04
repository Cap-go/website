import { trackAICrawlerResponse } from '@datafast/ai-crawl'
import { LLMS_WHEN_TO_USE_PATHS, markdownNotFoundResponse, prefersMarkdown, stripRewrittenAssetHeaders, withLlmsWhenToUse } from '../../../shared/agentDiscovery'
import { withDevHostNoindex } from '../../../shared/devHostNoindex'
import { permanentTrailingSlashLocation } from '../../../shared/trailingSlashRedirect'
import { withTranslationReadiness, type TranslationStoreReader } from '../../../shared/translationReadiness'

interface Env {
  TRANSLATION_STORE?: TranslationStoreReader
  ASSETS: {
    fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
  }
}

type RedirectStatus = 301 | 302
type RedirectDefinition = {
  destination: string
  status: RedirectStatus
}
type RedirectRow = readonly [source: string, destination: string, status: RedirectStatus]

const redirectRows: RedirectRow[] = [
  ['/sitemap-docs-0.xml/', '/sitemap-docs-0.xml', 301],
  ['/docs/getting-started/', '/docs/getting-started/quickstart/', 301],
  ['/docs/plugins/updater/cloud-mode/getting-started/', '/docs/getting-started/quickstart/', 301],
  ['/docs/plugins/updater/commonProblems/', '/docs/plugins/updater/commonproblems/', 301],
  ['/docs/cli/overview/', '/docs/cli/', 301],
  ['/docs/cli/overview', '/docs/cli/', 301],
  ['/docs/cli/reference/', '/docs/cli/commands/', 301],
  ['/docs/cli/commands/build/', '/docs/cli/reference/build/', 301],
  ['/docs/tooling/cli/', '/docs/cli/', 301],
  ['/docs/plugin/cloud-mode/getting-started/', '/docs/getting-started/quickstart/', 301],
  ['/docs/plugin/api', '/docs/plugins/updater/api/', 301],
  ['/docs/plugin/api/', '/docs/plugins/updater/api/', 301],
  ['/docs/plugin/cloud-mode/auto-update', '/docs/getting-started/add-an-app/', 301],
  ['/docs/plugin/cloud-mode/auto-update/', '/docs/getting-started/add-an-app/', 301],
  ['/docs/plugin/cloud-mode/manual-update', '/docs/getting-started/deploy/', 301],
  ['/docs/plugin/cloud-mode/manual-update/', '/docs/getting-started/deploy/', 301],
  ['/docs/plugin/cloud-mode/channel-system', '/docs/live-updates/channels/', 301],
  ['/docs/plugin/cloud-mode/channel-system/', '/docs/live-updates/channels/', 301],
  ['/docs/plugin/cloud-mode/hybrid-update', '/docs/live-updates/differentials/', 301],
  ['/docs/plugin/cloud-mode/hybrid-update/', '/docs/live-updates/differentials/', 301],
  ['/docs/plugin/cloud-mode/authentication', '/security/', 301],
  ['/docs/plugin/cloud-mode/authentication/', '/security/', 301],
  ['/docs/plugin/debugging', '/docs/plugins/updater/debugging/', 301],
  ['/docs/plugin/debugging/', '/docs/plugins/updater/debugging/', 301],
  ['/docs/plugin/settings', '/docs/plugins/updater/settings/', 301],
  ['/docs/plugin/settings/', '/docs/plugins/updater/settings/', 301],
  ['/docs/plugin/auto-update', '/docs/plugins/updater/settings/', 301],
  ['/docs/plugin/know-issues', '/docs/plugins/updater/known-issues/', 301],
  ['/docs/plugin/know-issues/', '/docs/plugins/updater/known-issues/', 301],
  ['/docs/plugin/self-hosted/getting-started', '/docs/plugins/updater/self-hosted/getting-started/', 301],
  ['/docs/plugin/self-hosted/getting-started/', '/docs/plugins/updater/self-hosted/getting-started/', 301],
  ['/docs/plugin/self-hosted/auto-update/', '/docs/plugins/updater/self-hosted/auto-update/', 301],
  ['/docs/plugin/self-hosted/auto-update', '/docs/plugins/updater/self-hosted/auto-update/', 301],
  ['/docs/plugin/self-hosted/manual-update/', '/docs/plugins/updater/self-hosted/manual-update/', 301],
  ['/docs/plugin/self-hosted/encrypted-bundles/', '/docs/plugins/updater/self-hosted/encrypted-bundles/', 301],
  ['/docs/plugin/self-hosted/handling-updates/', '/docs/plugins/updater/self-hosted/handling-updates/', 301],
  ['/docs/plugin/self-hosted/local-dev/getting-started/', '/docs/plugins/updater/local-dev/getting-started/', 301],
  ['/docs/plugin/self-hosted/contributing/', '/docs/plugins/updater/local-dev/contributing/', 301],
  ['/docs/self-hosted/auto-update/update-endpoint', '/docs/plugins/updater/self-hosted/handling-updates/', 301],
  ['/docs/self-hosted/auto-update/update-endpoint/', '/docs/plugins/updater/self-hosted/handling-updates/', 301],
  ['/docs/self-hosted/auto-update', '/docs/plugins/updater/self-hosted/auto-update/', 301],
  ['/docs/self-hosted/auto-update/', '/docs/plugins/updater/self-hosted/auto-update/', 301],
  ['/docs/self-hosted/getting-started/', '/docs/plugins/updater/self-hosted/getting-started/', 301],
  ['/docs/self-hosted/local-dev/getting-started/', '/docs/plugins/updater/local-dev/getting-started/', 301],
  ['/docs/self-hosted/local-dev/cli/', '/docs/plugins/updater/local-dev/cli/', 301],
  ['/docs/upgrade/encryption-v1-to-v2/', '/docs/cli/migrations/encryption/', 301],
  ['/docs/plugins/electron-updater/migration/', '/docs/plugins/electron-updater/getting-started/', 301],
  ['/docs/plugins/updater/auto-update', '/docs/plugins/updater/notify-app-ready/', 301],
  ['/docs/plugins/capacitor-camera-preview/', '/docs/plugins/camera-preview/', 301],
  ['/docs/plugins/capacitor-camera-preview/getting-started/', '/docs/plugins/camera-preview/getting-started/', 301],
  ['/docs/plugins/ricoh360-camera-plugin', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/capacitor-supabase', '/docs/plugins/supabase/', 301],
  ['/docs/plugins/capacitor-supabase/', '/docs/plugins/supabase/', 301],
  ['/docs/plugins/capacitor-neon', '/docs/plugins/neon/', 301],
  ['/docs/plugins/capacitor-neon/', '/docs/plugins/neon/', 301],
  ['/docs/plugins/capacitor-pretty-toast', '/docs/plugins/pretty-toast/', 301],
  ['/docs/plugins/capacitor-pretty-toast/', '/docs/plugins/pretty-toast/', 301],
  ['/docs/plugins/capacitor-sheets', '/docs/plugins/sheets/', 301],
  ['/docs/plugins/capacitor-sheets/', '/docs/plugins/sheets/', 301],
  ['/docs/plugins/ricoh360-camera-plugin/', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/ricoh360-camera-plugin/getting-started/', '/docs/plugins/ricoh360-camera/getting-started/', 301],
  ['/docs/plugins/capacitor-ricoh360', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/capacitor-ricoh360/', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/capacitor-ricoh360-camera-plugin', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/capacitor-ricoh360-camera-plugin/', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/capacitor-ricoh360-camera-plugin/getting-started/', '/docs/plugins/ricoh360-camera/getting-started/', 301],
  ['/docs/Plugins/ricoh360-camera-plugin/', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/Plugins/capacitor-ricoh360-camera-plugin/', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/plugins/capacitor-home-indicator/', '/docs/plugins/home-indicator/', 301],
  ['/docs/plugins/capacitor-home-indicator/getting-started/', '/docs/plugins/home-indicator/getting-started/', 301],
  ['/docs/plugins/capacitor-ivs-player/', '/docs/plugins/ivs-player/', 301],
  ['/docs/plugins/capacitor-ivs-player/getting-started/', '/docs/plugins/ivs-player/getting-started/', 301],
  ['/docs/plugins/capacitor-native-audio/', '/docs/plugins/native-audio/', 301],
  ['/docs/plugins/capacitor-native-audio/getting-started/', '/docs/plugins/native-audio/getting-started/', 301],
  ['/docs/plugins/capacitor-native-market/', '/docs/plugins/native-market/', 301],
  ['/docs/plugins/capacitor-native-market/getting-started/', '/docs/plugins/native-market/getting-started/', 301],
  ['/docs/plugins/capacitor-native-purchases/', '/docs/plugins/native-purchases/', 301],
  ['/docs/plugins/capacitor-native-purchases/getting-started/', '/docs/plugins/native-purchases/getting-started/', 301],
  ['/docs/cloud/native-builds/certificates/android/', '/docs/builder/android/', 301],
  ['/docs/cloud/native-builds/certificates/ios/', '/docs/builder/ios/', 301],
  ['/docs/CLI/Referencia/Aplicaci%C3%B3n/', '/docs/cli/reference/app/', 301],
  ['/docs/CLI/Referencia/Canal/', '/docs/cli/reference/channel/', 301],
  ['/docs/CLI/Referencia/Paquete/', '/docs/cli/reference/bundle/', 301],
  ['/docs/CLI/Referencia/doctor/', '/docs/cli/reference/doctor/', 301],
  ['/docs/CLI/Referencia/init/', '/docs/cli/reference/init/', 301],
  ['/docs/CLI/Referencia/key/', '/docs/cli/reference/key/', 301],
  ['/docs/getting-started/Agregar-an-Aplicaci%C3%B3n/', '/docs/getting-started/add-an-app/', 301],
  ['/docs/getting-started/Desplegar/', '/docs/getting-started/deploy/', 301],
  ['/docs/getting-started/Soluci%C3%B3n%20de%20problemas/', '/docs/getting-started/troubleshooting/', 301],
  ['/docs/getting-started/cicd-Integraci%C3%B3n/', '/docs/getting-started/cicd-integration/', 301],
  ['/docs/live-Actualizaciones/', '/docs/live-updates/', 301],
  ['/docs/live-Actualizaciones/Actualizar-behavior/', '/docs/live-updates/update-behavior/', 301],
  ['/docs/live-Actualizaciones/Canales/', '/docs/live-updates/channels/', 301],
  ['/docs/live-Actualizaciones/Reversiones/', '/docs/live-updates/rollbacks/', 301],
  ['/docs/live-Actualizaciones/differentials/', '/docs/live-updates/differentials/', 301],
  ['/docs/live-Actualizaciones/Integraciones/Azure-devops/', '/docs/live-updates/integrations/azure-devops/', 301],
  ['/docs/live-Actualizaciones/Integraciones/Bitbucket-pipeline/', '/docs/live-updates/integrations/bitbucket-pipeline/', 301],
  ['/docs/live-Actualizaciones/Integraciones/GitHub-actions/', '/docs/live-updates/integrations/github-actions/', 301],
  ['/docs/live-Actualizaciones/Integraciones/GitLab-ci/', '/docs/live-updates/integrations/gitlab-ci/', 301],
  ['/docs/Plugin/self-hosted/auto-Actualizar/', '/docs/plugins/updater/self-hosted/auto-update/', 301],
  ['/docs/Plugin/self-hosted/Contribuyendo/', '/docs/plugins/updater/local-dev/contributing/', 301],
  ['/docs/Plugin/self-hosted/handling-Actualizaciones/', '/docs/plugins/updater/self-hosted/handling-updates/', 301],
  ['/docs/Plugin/self-hosted/manual-Actualizar/', '/docs/plugins/updater/self-hosted/manual-update/', 301],
  ['/docs/Plugins/Capacitor-camera-preview/', '/docs/plugins/camera-preview/', 301],
  ['/docs/Plugins/Capacitor-home-indicator/', '/docs/plugins/home-indicator/', 301],
  ['/docs/Plugins/Capacitor-ivs-player/', '/docs/plugins/ivs-player/', 301],
  ['/docs/Plugins/Capacitor-native-audio/', '/docs/plugins/native-audio/', 301],
  ['/docs/Plugins/Capacitor-native-market/', '/docs/plugins/native-market/', 301],
  ['/docs/Plugins/Capacitor-native-purchases/', '/docs/plugins/native-purchases/', 301],
  ['/docs/Plugins/accelerometer/', '/docs/plugins/accelerometer/', 301],
  ['/docs/Plugins/age-signals/', '/docs/plugins/age-signals/', 301],
  ['/docs/Plugins/alarm/', '/docs/plugins/alarm/', 301],
  ['/docs/Plugins/android-inline-Instalar/', '/docs/plugins/android-inline-install/', 301],
  ['/docs/Plugins/android-kiosk/', '/docs/plugins/android-kiosk/', 301],
  ['/docs/Plugins/android-usagestatsmanager/', '/docs/plugins/android-usagestatsmanager/', 301],
  ['/docs/Plugins/appinsights/', '/docs/plugins/appinsights/', 301],
  ['/docs/Plugins/audio-recorder/', '/docs/plugins/audio-recorder/', 301],
  ['/docs/Plugins/autofill-Guardar-password/', '/docs/plugins/autofill-save-password/', 301],
  ['/docs/Plugins/background-geolocation/', '/docs/plugins/background-geolocation/', 301],
  ['/docs/Plugins/barometer/', '/docs/plugins/barometer/', 301],
  ['/docs/Plugins/contacts/', '/docs/plugins/contacts/', 301],
  ['/docs/Plugins/crisp/', '/docs/plugins/crisp/', 301],
  ['/docs/Plugins/data-storage-sqlite/', '/docs/plugins/data-storage-sqlite/', 301],
  ['/docs/Plugins/downloader/', '/docs/plugins/downloader/', 301],
  ['/docs/Plugins/ffmpeg/', '/docs/plugins/ffmpeg/', 301],
  ['/docs/Plugins/flash/', '/docs/plugins/flash/', 301],
  ['/docs/Plugins/gtm/', '/docs/plugins/gtm/', 301],
  ['/docs/Plugins/ibeacon/', '/docs/plugins/ibeacon/', 301],
  ['/docs/Plugins/inappbrowser/', '/docs/plugins/inappbrowser/', 301],
  ['/docs/Plugins/is-root/', '/docs/plugins/is-root/', 301],
  ['/docs/Plugins/jw-player/', '/docs/plugins/jw-player/', 301],
  ['/docs/Plugins/launch-navigator/', '/docs/plugins/launch-navigator/', 301],
  ['/docs/Plugins/live-reload/', '/docs/plugins/live-reload/', 301],
  ['/docs/Plugins/llm/', '/docs/plugins/llm/', 301],
  ['/docs/Plugins/mute/', '/docs/plugins/mute/', 301],
  ['/docs/Plugins/native-biometric/', '/docs/plugins/native-biometric/', 301],
  ['/docs/Plugins/nativegeocoder/', '/docs/plugins/nativegeocoder/', 301],
  ['/docs/Plugins/navigation-bar/', '/docs/plugins/navigation-bar/', 301],
  ['/docs/Plugins/nfc/', '/docs/plugins/nfc/', 301],
  ['/docs/Plugins/persistent-account/', '/docs/plugins/persistent-account/', 301],
  ['/docs/Plugins/ricoh360-camera/', '/docs/plugins/ricoh360-camera/', 301],
  ['/docs/Plugins/screen-recorder/', '/docs/plugins/screen-recorder/', 301],
  ['/docs/Plugins/shake/', '/docs/plugins/shake/', 301],
  ['/docs/Plugins/social-login/', '/docs/plugins/social-login/', 301],
  ['/docs/Plugins/social-login/apple/general/', '/docs/plugins/social-login/apple/general/', 301],
  ['/docs/Plugins/social-login/facebook/', '/docs/plugins/social-login/facebook/', 301],
  ['/docs/Plugins/social-login/google/general/', '/docs/plugins/social-login/google/general/', 301],
  ['/docs/Plugins/streamcall/', '/docs/plugins/streamcall/', 301],
  ['/docs/Plugins/textinteraction/getting-started/', '/docs/plugins/textinteraction/getting-started/', 301],
  ['/docs/Plugins/twilio-voice/', '/docs/plugins/twilio-voice/', 301],
  ['/docs/Plugins/updater/', '/docs/plugins/updater/', 301],
  ['/docs/Plugins/uploader/', '/docs/plugins/uploader/', 301],
  ['/docs/Plugins/video-player/', '/docs/plugins/video-player/', 301],
  ['/docs/Plugins/volume-buttons/', '/docs/plugins/volume-buttons/', 301],
  ['/docs/Plugins/wechat/', '/docs/plugins/wechat/', 301],
  ['/docs/Plugins/wifi/getting-started/', '/docs/plugins/wifi/getting-started/', 301],
  ['/docs/Plugins/youtube-player/', '/docs/plugins/youtube-player/', 301],
  ['/docs/Preguntas%20frecuentes/', '/docs/faq/', 301],
  ['/docs/public-API/API-keys/', '/docs/public-api/api-keys/', 301],
  ['/docs/public-API/Dispositivos/', '/docs/public-api/devices/', 301],
  ['/docs/public-API/Estad%C3%ADsticas/', '/docs/public-api/statistics/', 301],
  ['/docs/public-API/Miembros/', '/docs/public-api/members/', 301],
  ['/docs/public-API/Organizaciones/', '/docs/public-api/organizations/', 301],
  ['/docs/public-API/Paquetes/', '/docs/public-api/bundles/', 301],
  ['/docs/public-api/canales/', '/docs/public-api/channels/', 301],
  ['/docs/self-hosted/auto-Actualizar/Actualizar-endpoint', '/docs/plugins/updater/self-hosted/handling-updates/', 301],
  ['/docs/plugins/social-login/firebase/google/android/general/', '/docs/plugins/social-login/firebase/google/general/', 301],
  ['/docs/plugins/social-login/firebase/google/ios/general/', '/docs/plugins/social-login/firebase/google/general/', 301],
  ['/docs/plugins/social-login/firebase/introduction/google/android/', '/docs/plugins/social-login/firebase/google/android/', 301],
  ['/docs/plugins/social-login/firebase/introduction/google/general/', '/docs/plugins/social-login/firebase/google/general/', 301],
  ['/docs/plugins/social-login/firebase/introduction/google/ios/', '/docs/plugins/social-login/firebase/google/ios/', 301],
  ['/docs/plugins/social-login/firebase/introduction/google/web/', '/docs/plugins/social-login/firebase/google/web/', 301],
  ['/docs/plugins/social-login/supabase/apple/android/general/', '/docs/plugins/social-login/supabase/apple/general/', 301],
  ['/docs/plugins/social-login/supabase/apple/ios/general/', '/docs/plugins/social-login/supabase/apple/general/', 301],
  ['/docs/plugins/social-login/supabase/apple/web/general/', '/docs/plugins/social-login/supabase/apple/general/', 301],
  ['/docs/plugins/social-login/supabase/introduction/Apple/android/', '/docs/plugins/social-login/supabase/apple/android/', 301],
  ['/docs/plugins/social-login/supabase/introduction/Apple/general/', '/docs/plugins/social-login/supabase/apple/general/', 301],
  ['/docs/plugins/social-login/supabase/introduction/Apple/ios/', '/docs/plugins/social-login/supabase/apple/ios/', 301],
  ['/docs/plugins/social-login/supabase/introduction/google/android/', '/docs/plugins/social-login/supabase/google/android/', 301],
  ['/docs/plugins/social-login/supabase/introduction/google/general/', '/docs/plugins/social-login/supabase/google/general/', 301],
  ['/docs/plugins/social-login/supabase/introduction/google/ios/', '/docs/plugins/social-login/supabase/google/ios/', 301],
  ['/docs/v3/plugin-api/', '/docs/plugins/updater/api/', 301],
  ['/docs/plugins/updater/self-hosted/contributing.mdx', '/docs/plugins/updater/local-dev/contributing/', 301],
  ['/docs/plugins/social-login/supabase/introduction/google/web/', '/docs/plugins/social-login/supabase/google/web/', 301],
]

const redirectMap = new Map<string, RedirectDefinition>(redirectRows.map(([source, destination, status]) => [source, { destination, status }]))

function decodePathname(pathname: string): string {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

function normalizeDocsRedirectKey(pathname: string): string {
  const decoded = decodePathname(pathname).normalize('NFC').toLowerCase()
  return decoded.length > 1 && decoded.endsWith('/') ? decoded.slice(0, -1) : decoded
}

const normalizedRedirectMap = new Map<string, RedirectDefinition>()
for (const [source, destination, status] of redirectRows) {
  const normalized = normalizeDocsRedirectKey(source)
  if (!normalizedRedirectMap.has(normalized)) {
    normalizedRedirectMap.set(normalized, { destination, status })
  }
}

function withTrailingSlashIfPage(pathname: string): string {
  if (!pathname || pathname.endsWith('/')) return pathname
  if (/\.[a-z0-9]{2,8}$/i.test(pathname)) return pathname
  return `${pathname}/`
}

export function resolveDocsRedirect(pathname: string): RedirectDefinition | null {
  const exact = redirectMap.get(pathname)
  if (exact) return exact
  const normalized = normalizedRedirectMap.get(normalizeDocsRedirectKey(pathname))
  if (normalized && normalized.destination !== pathname) return normalized

  // The Cloud Build docs moved to the Capgo Builder section (/docs/builder/).
  // Handled here because this worker serves /docs/* and does not apply public/_redirects.
  if (pathname === '/docs/cli/cloud-build' || pathname.startsWith('/docs/cli/cloud-build/')) {
    const rest = pathname.replace(/^\/docs\/cli\/cloud-build\/?/, '')
    return { destination: withTrailingSlashIfPage(`/docs/builder/${rest}`), status: 301 }
  }
  // Former _redirects splat: /docs/plugin/* → /docs/plugins/updater/:splat
  // Kept in code so CF never classifies later static _redirects as dynamic.
  if (pathname.startsWith('/docs/plugin/')) {
    const rest = pathname.slice('/docs/plugin/'.length)
    return { destination: withTrailingSlashIfPage(`/docs/plugins/updater/${rest}`), status: 301 }
  }
  return null
}

function redirectResponse(request: Request, redirect: RedirectDefinition): Response {
  const url = new URL(request.url)
  return Response.redirect(new URL(`${redirect.destination}${url.search}`, request.url).toString(), redirect.status)
}

function isStaleCapgoLogoAsset(pathname: string): boolean {
  return /^\/_docs\/capgo_logo\.[A-Za-z0-9_-]+\.webp$/.test(pathname)
}

async function capgoLogoFallback(request: Request, env: Env): Promise<Response> {
  const fallbackUrl = new URL('/capgo_logo.webp', request.url)
  return env.ASSETS.fetch(new Request(fallbackUrl, request))
}

type BackgroundContext = {
  waitUntil(promise: Promise<unknown>): void
}

const DATAFAST_WEBSITE_ID = 'dfid_hu0aLqOvk52g6hykzIZei'
const SKIP_AI_CRAWLER_TRACKING_HEADER = 'X-Capgo-Skip-AI-Crawler-Tracking'

function trackAICrawler(request: Request, response: Response, ctx?: BackgroundContext): Response {
  if (request.headers.get(SKIP_AI_CRAWLER_TRACKING_HEADER) !== '1') {
    trackAICrawlerResponse(request, response, ctx, { websiteId: DATAFAST_WEBSITE_ID })
  }
  return response
}

function shouldServeBrandedNotFound(pathname: string): boolean {
  if (/\.[a-z0-9]{2,8}$/i.test(pathname) && !pathname.endsWith('.html')) return false
  return true
}

// The llms files are copies of the docs for AI agents: fetchable, but kept out of web search results
// so they do not rank instead of the pages they summarize.
const LLMS_ROBOTS_TAG = 'noindex'

function withLlmsRobotsTag(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('X-Robots-Tag', LLMS_ROBOTS_TAG)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

const baseWorker = {
  async fetch(request: Request, env: Env, ctx?: BackgroundContext): Promise<Response> {
    const url = new URL(request.url)
    const pathname = url.pathname
    const redirect = resolveDocsRedirect(pathname)
    if (redirect) return trackAICrawler(request, redirectResponse(request, redirect), ctx)
    if (LLMS_WHEN_TO_USE_PATHS.has(pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      const llms = await env.ASSETS.fetch(request)
      if (llms.status === 200) {
        const headers = stripRewrittenAssetHeaders(new Headers(llms.headers))
        headers.set('Content-Type', 'text/plain; charset=utf-8')
        headers.set('X-Robots-Tag', LLMS_ROBOTS_TAG)
        if (request.method === 'HEAD') return trackAICrawler(request, new Response(null, { status: 200, headers }), ctx)
        const body = withLlmsWhenToUse(await llms.text())
        return trackAICrawler(request, new Response(body, { status: 200, headers }), ctx)
      }
      if (llms.ok) return trackAICrawler(request, withLlmsRobotsTag(llms), ctx)
    }
    const response = await env.ASSETS.fetch(request)
    const permanentTrailingSlashTarget = permanentTrailingSlashLocation(request.url, response)
    if (permanentTrailingSlashTarget) {
      return trackAICrawler(request, Response.redirect(new URL(permanentTrailingSlashTarget, request.url).toString(), 301), ctx)
    }
    if (pathname.startsWith('/_llms-txt/') && response.ok) {
      return trackAICrawler(request, withLlmsRobotsTag(response), ctx)
    }
    if (response.status === 404 && isStaleCapgoLogoAsset(pathname)) return trackAICrawler(request, await capgoLogoFallback(request, env), ctx)
    if (response.status === 404 && prefersMarkdown(request)) {
      return trackAICrawler(request, markdownNotFoundResponse(request), ctx)
    }
    if (response.status === 404 && shouldServeBrandedNotFound(pathname)) {
      const notFound = await env.ASSETS.fetch(new URL('/404.html', request.url))
      if (notFound.ok || notFound.status === 404) {
        const headers = new Headers(notFound.headers)
        headers.set('X-Robots-Tag', 'noindex, follow')
        headers.set('Cache-Control', 'no-store')
        headers.append('Vary', 'Accept')
        return trackAICrawler(
          request,
          new Response(request.method === 'HEAD' ? null : notFound.body, {
            status: 404,
            statusText: 'Not Found',
            headers,
          }),
          ctx,
        )
      }
    }
    return trackAICrawler(request, response, ctx)
  },
}

export default {
  ...baseWorker,
  async fetch(request: Request, env: Env, ctx?: BackgroundContext): Promise<Response> {
    return withDevHostNoindex(
      request,
      await withTranslationReadiness(
        request,
        await baseWorker.fetch(request, env, ctx),
        env.TRANSLATION_STORE,
        typeof caches === 'undefined' ? undefined : (caches as CacheStorage & { default?: Cache }).default,
      ),
    )
  },
}
