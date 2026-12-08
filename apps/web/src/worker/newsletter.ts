export const NEWSLETTER_PATH = '/api/newsletter'
/** Bento tags for the monthly tips newsletter: new list, kept apart from product users. */
export const NEWSLETTER_BENTO_TAGS = 'prospect,nl_tips'

export interface NewsletterEnv {
  BENTO_PUBLISHABLE_KEY?: string
  BENTO_SECRET_KEY?: string
  BENTO_SITE_UUID?: string
  TURNSTILE_SECRET_KEY?: string
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)
}

export async function handleNewsletterSubscribe(request: Request, env: NewsletterEnv, fetcher: Fetcher = fetch): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  const { BENTO_PUBLISHABLE_KEY: pk, BENTO_SECRET_KEY: sk, BENTO_SITE_UUID: site, TURNSTILE_SECRET_KEY: captchaSecret } = env
  if (!pk || !sk || !site || !captchaSecret) return json({ error: 'not_configured' }, 503)

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!isValidEmail(email)) return json({ error: 'invalid_email' }, 400)

  const token = request.headers.get('X-Turnstile-Token')?.trim()
  if (!token) return json({ error: 'invalid_captcha' }, 403)
  const captcha = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: captchaSecret, response: token, remoteip: request.headers.get('CF-Connecting-IP') ?? '' }),
  })
  const captchaResult = (await captcha.json().catch(() => null)) as { success?: boolean } | null
  if (captchaResult?.success !== true) return json({ error: 'invalid_captcha' }, 403)

  const bento = await fetcher(`https://app.bentonow.com/api/v1/batch/subscribers?site_uuid=${encodeURIComponent(site)}`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(`${pk}:${sk}`), 'Content-Type': 'application/json', 'User-Agent': 'Capgo' },
    body: JSON.stringify({ subscribers: [{ email, tags: NEWSLETTER_BENTO_TAGS }] }),
  })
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
