import { describe, expect, test } from 'bun:test'
import { runInNewContext } from 'node:vm'
import { DEFAULT_CTA_ROUND_CONFIG } from '../web/src/lib/ctaExperimentConfig'
import { withCtaExperiment } from '../web/src/worker/cta-experiment'
import { isPaidOfferRequest, withOfferCopy } from './offerCopy'

const NOW = Date.parse('2026-12-27T12:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000
const FRESH_ISO = new Date(NOW - 2 * DAY_MS).toISOString()

function sampleHtml(headers: HeadersInit = {}, status = 200): Response {
  const body =
    status === 304
      ? null
      : `<!doctype html><html lang="en"><head><title>Capgo</title></head><body>
      <p id="hero-trial-note">
        <span data-trial-copy><span data-cta-exp-slot="signup-note">14-day free trial. No credit card required</span></span>
        <span data-direct-copy data-nosnippet>14-day free trial. Credit card required</span>
      </p>
      <p id="agent-onboarding-signup-note">
        <span data-trial-copy>14-day free trial. No credit card required</span>
        <span data-direct-copy data-nosnippet>14-day free trial. Credit card required</span>
      </p>
      <div data-direct-copy data-nosnippet data-testid="direct-offer-details">Card required details</div>
      <div data-trial-copy>Standard trial extra</div>
    </body></html>`
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body ? String(body.length) : '0',
      ETag: '"abc123"',
      ...headers,
    },
  })
}

function cookieFor(payload: unknown): string {
  return `capgo_attribution=${encodeURIComponent(JSON.stringify(payload))}`
}

describe('isPaidOfferRequest', () => {
  test('recognises query params, /why/ routes, and fresh attribution cookies', () => {
    expect(isPaidOfferRequest(new Request('https://capgo.app/'), NOW)).toBe(false)
    expect(isPaidOfferRequest(new Request('https://capgo.app/?offer=trial_card'), NOW)).toBe(true)
    expect(isPaidOfferRequest(new Request('https://capgo.app/?offer=direct'), NOW)).toBe(true)
    expect(isPaidOfferRequest(new Request('https://capgo.app/?offer=other'), NOW)).toBe(false)
    expect(isPaidOfferRequest(new Request('https://capgo.app/why/live-updates/'), NOW)).toBe(true)
    expect(isPaidOfferRequest(new Request('https://capgo.app/fr/why/live-updates/'), NOW)).toBe(true)
    expect(
      isPaidOfferRequest(
        new Request('https://capgo.app/', {
          headers: { cookie: cookieFor({ offer: 'trial_card', offer_at: FRESH_ISO }) },
        }),
        NOW,
      ),
    ).toBe(true)
    expect(
      isPaidOfferRequest(
        new Request('https://capgo.app/', {
          headers: { cookie: cookieFor({ offer: 'direct', offer_at: FRESH_ISO }) },
        }),
        NOW,
      ),
    ).toBe(true)
  })

  test('rejects expired, future-skewed, missing timestamp, malformed, and unknown cookies', () => {
    const cases = [
      cookieFor({ offer: 'trial_card', offer_at: new Date(NOW - 181 * DAY_MS).toISOString() }),
      cookieFor({ offer: 'trial_card', offer_at: new Date(NOW + 2 * DAY_MS).toISOString() }),
      cookieFor({ offer: 'trial_card' }),
      cookieFor({ offer: 'unknown', offer_at: FRESH_ISO }),
      'capgo_attribution=%7Bnot-json',
    ]
    for (const cookie of cases) {
      expect(isPaidOfferRequest(new Request('https://capgo.app/', { headers: { cookie } }), NOW)).toBe(false)
    }
  })
})

describe('withOfferCopy', () => {
  test('strips [data-direct-copy] and keeps [data-trial-copy] for normal GET HTML requests', async () => {
    const response = withOfferCopy(new Request('https://capgo.app/'), sampleHtml(), NOW)
    expect(response.headers.get('Content-Length')).toBeNull()
    expect(response.headers.get('ETag')).toBeNull()
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')

    const body = await response.text()
    expect(body).toContain('data-offer-mode="trial"')
    expect(body).not.toContain('data-offer="direct"')
    expect(body).toContain('data-trial-copy')
    expect(body).toContain('No credit card required')
    expect(body).not.toContain('data-direct-copy')
    expect(body).not.toContain('Credit card required')
    expect(body).not.toContain('direct-offer-details')
  })

  test('preserves existing Cache-Control header when it already includes no-store', () => {
    const strict = 'private, no-store, no-cache, must-revalidate, max-age=0'
    const response = withOfferCopy(new Request('https://capgo.app/fr/'), sampleHtml({ 'Cache-Control': strict }), NOW)
    expect(response.headers.get('Cache-Control')).toBe(strict)
  })

  test('strips [data-trial-copy] and tags data-offer="direct" for paid-ad requests', async () => {
    const requests = [
      new Request('https://capgo.app/?offer=trial_card'),
      new Request('https://capgo.app/?offer=direct'),
      new Request('https://capgo.app/why/live-updates/'),
      new Request('https://capgo.app/fr/why/live-updates/'),
      new Request('https://capgo.app/', { headers: { cookie: cookieFor({ offer: 'trial_card', offer_at: FRESH_ISO }) } }),
    ]

    for (const request of requests) {
      const response = withOfferCopy(request, sampleHtml(), NOW)
      const body = await response.text()
      expect(body).toContain('data-offer="direct"')
      expect(body).toContain('data-offer-mode="direct"')
      expect(body).toContain('data-direct-copy')
      expect(body).toContain('Credit card required')
      expect(body).toContain('direct-offer-details')
      expect(body).not.toContain('data-trial-copy')
      expect(body).not.toContain('No credit card required')
      expect(body).not.toContain('Standard trial extra')
    }
  })

  test('passes expired, future-skewed, missing-timestamp, malformed, and unknown cookies as trial mode', async () => {
    const cookies = [
      cookieFor({ offer: 'trial_card', offer_at: new Date(NOW - 180 * DAY_MS).toISOString() }),
      cookieFor({ offer: 'trial_card', offer_at: new Date(NOW + 25 * 60 * 60 * 1000).toISOString() }),
      cookieFor({ offer: 'trial_card' }),
      cookieFor({ offer: 'freebie', offer_at: FRESH_ISO }),
      'capgo_attribution={bad',
    ]
    for (const cookie of cookies) {
      const body = await withOfferCopy(new Request('https://capgo.app/', { headers: { cookie } }), sampleHtml(), NOW).text()
      expect(body).toContain('data-offer-mode="trial"')
      expect(body).not.toContain('data-direct-copy')
      expect(body).not.toContain('Credit card required')
    }
  })

  test('passes translation origin, non-GET, non-200, and non-HTML responses through untouched', () => {
    const originReq = new Request('https://capgo.app/', { headers: { 'X-Capgo-Translation-Origin': 'english' } })
    const originRes = sampleHtml()
    expect(withOfferCopy(originReq, originRes, NOW)).toBe(originRes)

    const headRes = sampleHtml()
    expect(withOfferCopy(new Request('https://capgo.app/', { method: 'HEAD' }), headRes, NOW)).toBe(headRes)

    const postRes = sampleHtml()
    expect(withOfferCopy(new Request('https://capgo.app/', { method: 'POST' }), postRes, NOW)).toBe(postRes)

    const notModified = sampleHtml({}, 304)
    expect(withOfferCopy(new Request('https://capgo.app/'), notModified, NOW)).toBe(notModified)

    const notFound = sampleHtml({}, 404)
    expect(withOfferCopy(new Request('https://capgo.app/'), notFound, NOW)).toBe(notFound)

    const jsonRes = new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } })
    expect(withOfferCopy(new Request('https://capgo.app/'), jsonRes, NOW)).toBe(jsonRes)

    const cssRes = new Response('body{}', { headers: { 'Content-Type': 'text/css' } })
    expect(withOfferCopy(new Request('https://capgo.app/'), cssRes, NOW)).toBe(cssRes)
  })

  test('composes cleanly after withCtaExperiment without leaking card-required copy', async () => {
    const request = new Request('https://capgo.app/?cta_override=v05')
    const afterCta = await withCtaExperiment(request, sampleHtml(), {}, undefined, {
      cache: null,
      configOverride: DEFAULT_CTA_ROUND_CONFIG,
    })
    const body = await withOfferCopy(request, afterCta, NOW).text()
    expect(body).toContain('Trusted on 90M+ devices · 14-day free trial · No card')
    expect(body).not.toContain('Credit card required')
    expect(body).not.toContain('data-direct-copy')
  })

  test('appends an inline head guard in trial mode that recovers stale cached Attribution scripts', async () => {
    const body = await withOfferCopy(new Request('https://capgo.app/fr/pricing/'), sampleHtml(), NOW).text()
    const scriptMatch = body.match(/<head>[\s\S]*?<script>([\s\S]*?)<\/script>[\s\S]*?<\/head>/)
    expect(scriptMatch).not.toBeNull()
    const guardScript = scriptMatch![1]

    function runGuard({
      dataOffer,
      cookie = '',
      allowCookies = true,
      throwCookies = false,
      throwSessionStorage = false,
      sessionStore = new Map<string, string>(),
      href = 'https://capgo.app/fr/pricing/#calculator',
    }: {
      dataOffer: string | null
      cookie?: string
      allowCookies?: boolean
      throwCookies?: boolean
      throwSessionStorage?: boolean
      sessionStore?: Map<string, string>
      href?: string
    }) {
      const attrs = new Map<string, string>()
      if (dataOffer !== null) attrs.set('data-offer', dataOffer)
      let currentCookie = allowCookies ? cookie : ''
      let reloads = 0
      const replaces: string[] = []
      const writtenCookies: string[] = []
      const doc = {
        get cookie() {
          if (throwCookies) throw new Error('SecurityError')
          return allowCookies ? currentCookie : ''
        },
        set cookie(value: string) {
          if (throwCookies) throw new Error('SecurityError')
          if (!allowCookies) return
          writtenCookies.push(value)
          const pair = value.split(';')[0]
          currentCookie = currentCookie ? `${currentCookie}; ${pair}` : pair
        },
        documentElement: {
          getAttribute: (name: string) => attrs.get(name) ?? null,
          removeAttribute: (name: string) => attrs.delete(name),
        },
      }
      const sessionStorage = {
        getItem: (key: string) => {
          if (throwSessionStorage) throw new Error('blocked')
          return sessionStore.get(key) ?? null
        },
        setItem: (key: string, value: string) => {
          if (throwSessionStorage) throw new Error('blocked')
          sessionStore.set(key, value)
        },
      }
      runInNewContext(guardScript, {
        URL,
        document: doc,
        sessionStorage,
        location: {
          href,
          protocol: 'https:',
          reload: () => {
            reloads += 1
          },
          replace: (next: string) => {
            replaces.push(next)
          },
        },
      })
      return { attrs, reloads, replaces, writtenCookies, sessionStore }
    }

    // No-op when data-offer is not "direct" (organic visits or updated Attribution.astro).
    const noop = runGuard({ dataOffer: null })
    expect(noop.reloads).toBe(0)
    expect(noop.replaces).toEqual([])

    // Stale script on non-affiliate URL: removes attribute, reloads once, and does not write capgo_offer_sync=1.
    const session = new Map<string, string>()
    const first = runGuard({ dataOffer: 'direct', cookie: 'capgo_attribution=%7B%22offer%22%3A%22trial_card%22%7D', sessionStore: session })
    expect(first.attrs.has('data-offer')).toBe(false)
    expect(first.reloads).toBe(1)
    expect(first.replaces).toEqual([])
    expect(first.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=1;'))).toBe(false)

    const second = runGuard({ dataOffer: 'direct', cookie: 'capgo_attribution=%7B%22offer%22%3A%22trial_card%22%7D', sessionStore: session })
    expect(second.attrs.has('data-offer')).toBe(false)
    expect(second.reloads).toBe(0)
    expect(second.replaces).toEqual([])

    // Stale script on affiliate URL: sets capgo_offer_sync=1 before reloading.
    const affReload = runGuard({
      dataOffer: 'direct',
      cookie: 'capgo_attribution=%7B%22offer%22%3A%22trial_card%22%7D',
      sessionStore: new Map(),
      href: 'https://capgo.app/fr/pricing/?via=partner#calculator',
    })
    expect(affReload.attrs.has('data-offer')).toBe(false)
    expect(affReload.reloads).toBe(1)
    expect(affReload.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=1;'))).toBe(true)

    // Throwing sessionStorage with working cookies on affiliate URL: sets capgo_offer_sync=1 and replaces to ?offer=trial_card.
    const blockedSession = runGuard({
      dataOffer: 'direct',
      cookie: 'capgo_attribution=%7B%22offer%22%3A%22trial_card%22%7D',
      throwSessionStorage: true,
      href: 'https://capgo.app/fr/pricing/?ref=partner#calculator',
    })
    expect(blockedSession.attrs.has('data-offer')).toBe(false)
    expect(blockedSession.reloads).toBe(0)
    expect(blockedSession.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=1;'))).toBe(true)
    expect(blockedSession.replaces).toEqual(['https://capgo.app/fr/pricing/?ref=partner&offer=trial_card#calculator'])

    // Blocked or throwing cookies on affiliate URL: removes attribute, strips affiliate param, and falls back to ?offer=trial_card.
    const blockedCookies = runGuard({
      dataOffer: 'direct',
      cookie: 'capgo_attribution=%7B%7D',
      allowCookies: false,
      href: 'https://capgo.app/fr/pricing/?via=partner#calculator',
    })
    expect(blockedCookies.attrs.has('data-offer')).toBe(false)
    expect(blockedCookies.reloads).toBe(0)
    expect(blockedCookies.replaces).toEqual(['https://capgo.app/fr/pricing/?offer=trial_card#calculator'])

    const throwingCookies = runGuard({
      dataOffer: 'direct',
      cookie: 'capgo_attribution=%7B%7D',
      throwCookies: true,
      href: 'https://capgo.app/fr/pricing/?via=partner#calculator',
    })
    expect(throwingCookies.attrs.has('data-offer')).toBe(false)
    expect(throwingCookies.reloads).toBe(0)
    expect(throwingCookies.replaces).toEqual(['https://capgo.app/fr/pricing/?offer=trial_card#calculator'])
  })
})
