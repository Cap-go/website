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
    expect((await handleNewsletterSubscribe(new Request('https://capgo.app/api/newsletter'), env, recorder().fetcher)).status).toBe(405)
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }), env, recorder(true, 500).fetcher)).status).toBe(502)
    const rejected = async (url: string) => (url.includes('turnstile') ? Response.json({ success: true }) : Response.json({ results: 0, failed: 1 }))
    expect((await handleNewsletterSubscribe(post({ email: 'a@b.co' }), env, rejected)).status).toBe(502)
  })

  test('isValidEmail', () => {
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail('a@b')).toBe(false)
    expect(isValidEmail('a b@c.co')).toBe(false)
  })
})
