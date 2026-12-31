import { readBoundedText } from '../../../shared/readBoundedText'

export const NEWSLETTER_PATH = '/api/newsletter'
/** Bento tags for the monthly tips newsletter: new list, kept apart from product users. */
export const NEWSLETTER_BENTO_TAGS = 'prospect,nl_tips'
const MAX_NEWSLETTER_BODY_BYTES = 8 * 1024
const UPSTREAM_TIMEOUT_MS = 10_000

export interface NewsletterEnv {
  BENTO_PUBLISHABLE_KEY?: string
  BENTO_SECRET_KEY?: string
  BENTO_SITE_UUID?: string
  TURNSTILE_SECRET_KEY?: string
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>

const json = (body: unknown, status: number, extraHeaders?: HeadersInit) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extraHeaders },
  })

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)
}

export async function handleNewsletterSubscribe(request: Request, env: NewsletterEnv, fetcher: Fetcher = fetch): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' })
  const { BENTO_PUBLISHABLE_KEY: pk, BENTO_SECRET_KEY: sk, BENTO_SITE_UUID: site, TURNSTILE_SECRET_KEY: captchaSecret } = env
  if (!pk || !sk || !site || !captchaSecret) return json({ error: 'not_configured' }, 503)

  const bodyRead = await readBoundedText(request, MAX_NEWSLETTER_BODY_BYTES)
  if (bodyRead.status === 'too_large') return json({ error: 'payload_too_large' }, 413)
  if (bodyRead.status !== 'ok') return json({ error: 'invalid_email' }, 400)

  let body: { email?: unknown } | null = null
  try {
    const parsed: unknown = JSON.parse(bodyRead.text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      body = parsed as { email?: unknown }
    }
  } catch {
    body = null
  }
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!isValidEmail(email)) return json({ error: 'invalid_email' }, 400)

  const token = request.headers.get('X-Turnstile-Token')?.trim()
  if (!token) return json({ error: 'invalid_captcha' }, 403)

  let captcha: Response
  try {
    captcha = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: captchaSecret, response: token, remoteip: request.headers.get('CF-Connecting-IP') ?? '' }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
  } catch (error) {
    console.error('newsletter: turnstile verify error', error)
    return json({ error: 'upstream_failed' }, 502)
  }
  if (!captcha.ok) {
    console.error('newsletter: turnstile verify failed', captcha.status)
    return json({ error: 'upstream_failed' }, 502)
  }
  const captchaResult = (await captcha.json().catch(() => null)) as { success?: boolean } | null
  if (captchaResult?.success !== true) return json({ error: 'invalid_captcha' }, 403)

  let bento: Response
  try {
    bento = await fetcher(`https://app.bentonow.com/api/v1/batch/subscribers?site_uuid=${encodeURIComponent(site)}`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(`${pk}:${sk}`), 'Content-Type': 'application/json', 'User-Agent': 'Capgo' },
      body: JSON.stringify({ subscribers: [{ email, tags: NEWSLETTER_BENTO_TAGS }] }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
  } catch (error) {
    console.error('newsletter: bento subscribe error', error)
    return json({ error: 'upstream_failed' }, 502)
  }
  if (!bento.ok) {
    console.error('newsletter: bento subscribe failed', bento.status)
    return json({ error: 'upstream_failed' }, 502)
  }
  // Bento answers 2xx with { results: 0, failed: 1 } when it rejects the record.
  const imported = (await bento.json().catch(() => null)) as { results?: unknown } | null
  if (typeof imported?.results !== 'number' || imported.results < 1) {
    console.error('newsletter: bento did not accept subscriber', bento.status)
    return json({ error: 'upstream_failed' }, 502)
  }
  return json({ ok: true }, 200)
}
