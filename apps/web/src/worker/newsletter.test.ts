import { describe, expect, test } from 'bun:test'
import { NEWSLETTER_BENTO_TAGS, handleNewsletterSubscribe, isValidEmail } from './newsletter'

const env = { BENTO_PUBLISHABLE_KEY: 'pk', BENTO_SECRET_KEY: 'sk', BENTO_SITE_UUID: 'site', TURNSTILE_SECRET_KEY: 'ts' }

function recorder(captchaOk = true, bentoStatus = 200) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    if (url.includes('turnstile')) return Response.json({ success: captchaOk })
    return Response.json({ results: bentoStatus === 200 ? 1 : 0, failed: 0 }, { status: bentoStatus })
  }
  return { calls, fetcher }
}

const post = (body: unknown, token: string | null = 'tok') =>
  new Request('https://capgo.app/api/newsletter', {
    method: 'POST',
    headers: token ? { 'X-Turnstile-Token': token } : {},
    body: JSON.stringify(body),
  })

describe('handleNewsletterSubscribe', () => {
  test('verifies the captcha then tags the subscriber in Bento', async () => {
    const { calls, fetcher } = recorder()
    const res = await handleNewsletterSubscribe(post({ email: ' Dev@Example.com ' }), env, fetcher)
    expect(res.status).toBe(200)
    expect(calls).toHaveLength(2)
    expect(calls[1].url).toBe('https://app.bentonow.com/api/v1/batch/subscribers?site_uuid=site')
    expect(new Headers(calls[1].init.headers).get('Authorization')).toBe(`Basic ${btoa('pk:sk')}`)
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ subscribers: [{ email: 'dev@example.com', tags: NEWSLETTER_BENTO_TAGS }] })
  })

  test('rejects bad input without calling Bento', async () => {
    const { calls, fetcher } = recorder(false)
    expect((await handleNewsletterSubscribe(post({ email: 'nope' }), env, fetcher)).status).toBe(400)
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }, null), env, fetcher)).status).toBe(403)
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }), env, fetcher)).status).toBe(403)
    expect(calls.some((c) => c.url.includes('bentonow'))).toBe(false)
  })

  test('reports missing config, wrong method and upstream failure', async () => {
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }), {}, recorder().fetcher)).status).toBe(503)
    const methodNotAllowed = await handleNewsletterSubscribe(new Request('https://capgo.app/api/newsletter'), env, recorder().fetcher)
    expect(methodNotAllowed.status).toBe(405)
    expect(methodNotAllowed.headers.get('Allow')).toBe('POST')
    expect(methodNotAllowed.headers.get('Cache-Control')).toBe('no-store')
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }), env, recorder(true, 500).fetcher)).status).toBe(502)
    const rejected = async (url: string) => (url.includes('turnstile') ? Response.json({ success: true }) : Response.json({ results: 0, failed: 1 }))
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }), env, rejected)).status).toBe(502)
  })

  test('rejects oversized payloads with 413 before upstream calls', async () => {
    const { calls, fetcher } = recorder()
    const oversized = new Request('https://capgo.app/api/newsletter', {
      method: 'POST',
      headers: { 'X-Turnstile-Token': 'tok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'dev@example.com', pad: 'x'.repeat(9 * 1024) }),
    })
    const res = await handleNewsletterSubscribe(oversized, env, fetcher)
    expect(res.status).toBe(413)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'payload_too_large' })
    expect(calls).toHaveLength(0)
  })

  test('returns 502 with no-store on Turnstile 5xx, Turnstile network failure, or Bento timeout and attaches AbortSignal', async () => {
    const seenSignals: Array<AbortSignal | null | undefined> = []
    const turnstile500 = await handleNewsletterSubscribe(post({ email: 'dev@example.com' }), env, async (_url, init) => {
      seenSignals.push(init.signal)
      return new Response('turnstile unavailable', { status: 503 })
    })
    expect(turnstile500.status).toBe(502)
    expect(turnstile500.headers.get('Cache-Control')).toBe('no-store')
    expect(await turnstile500.json()).toEqual({ error: 'upstream_failed' })

    const turnstileThrow = await handleNewsletterSubscribe(post({ email: 'dev@example.com' }), env, async (_url, init) => {
      seenSignals.push(init.signal)
      throw new DOMException('timed out', 'TimeoutError')
    })
    expect(turnstileThrow.status).toBe(502)
    expect(turnstileThrow.headers.get('Cache-Control')).toBe('no-store')
    expect(await turnstileThrow.json()).toEqual({ error: 'upstream_failed' })

    const bentoThrow = await handleNewsletterSubscribe(post({ email: 'dev@example.com' }), env, async (url, init) => {
      seenSignals.push(init.signal)
      if (url.includes('turnstile')) return Response.json({ success: true })
      throw new Error('connection reset')
    })
    expect(bentoThrow.status).toBe(502)
    expect(bentoThrow.headers.get('Cache-Control')).toBe('no-store')
    expect(await bentoThrow.json()).toEqual({ error: 'upstream_failed' })
    expect(seenSignals.length).toBe(4)
    expect(seenSignals.every((signal) => signal instanceof AbortSignal)).toBe(true)
  })

  test('isValidEmail', () => {
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail('a@b')).toBe(false)
    expect(isValidEmail('a b@c.co')).toBe(false)
  })
})
