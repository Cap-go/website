import { describe, expect, test } from 'bun:test'
import { EXP_VISITOR_STORAGE_KEY } from '../lib/conversionExperiments'
import { DEFAULT_CTA_ROUND_CONFIG, type CtaRoundConfig } from '../lib/ctaExperimentConfig'
import { resetCtaConfigBackoffForTests, withCtaExperiment } from './cta-experiment'

const sampleHtml = () =>
  new Response(
    `<!doctype html><html lang="en"><head><title>Capgo</title></head><body>
      <a data-cta-exp-button="nav" href="/register/"><span data-cta-exp-slot="nav-primary">Start for free</span></a>
      <a data-cta-exp-button="signup" href="/register/"><span data-trial-copy><span data-cta-exp-slot="signup-primary">Get started for free</span></span><span data-direct-copy>Start shipping now</span></a>
      <p><span data-trial-copy><span data-cta-exp-slot="signup-note">14-day free trial. No credit card required</span></span></p>
      <a data-cta-exp-button="pricing" href="/register/"><span data-cta-exp-slot="pricing-primary">Start 14-day free trial</span></a>
      <button type="submit"><span data-cta-exp-slot="register-submit">Create account</span></button>
    </body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

describe('withCtaExperiment', () => {
  test('rewrites CTA slots and applies style attribute for overridden treatment variant', async () => {
    const request = new Request('https://capgo.app/?cta_override=v03')
    const response = await withCtaExperiment(request, sampleHtml(), {}, undefined, {
      cache: null,
      configOverride: DEFAULT_CTA_ROUND_CONFIG,
    })

    expect(response.headers.get('X-Capgo-Cta-Round')).toBe('r1')
    expect(response.headers.get('X-Capgo-Cta-Variant')).toBe('v03')
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('Set-Cookie')).toBeNull()

    const body = await response.text()
    expect(body).toContain('<meta name="capgo-cta-round" content="r1">')
    expect(body).toContain('<meta name="capgo-cta-variant" content="v03">')
    expect(body).toContain('<span data-cta-exp-slot="signup-primary">Try free — No credit card</span>')
    expect(body).toContain('<span data-cta-exp-slot="nav-primary">Try free</span>')
    expect(body).toContain('<span data-cta-exp-slot="pricing-primary">Try free · No card</span>')
    expect(body).toContain('<span data-cta-exp-slot="register-submit">Start 14-day free trial</span>')
    expect(body).toContain('<span data-cta-exp-slot="signup-note">Full 14-day access · Cancel or walk away anytime</span>')
    expect(body).toContain('data-cta-exp-style="emerald"')
    // Paid-ad direct copy stays completely untouched
    expect(body).toContain('<span data-direct-copy>Start shipping now</span>')
  })

  test('preserves control copy while tagging meta headers and setting sticky visitor cookie', async () => {
    const request = new Request('https://capgo.app/?cta_override=control')
    const response = await withCtaExperiment(request, sampleHtml(), {}, undefined, {
      cache: null,
      configOverride: DEFAULT_CTA_ROUND_CONFIG,
    })

    expect(response.headers.get('X-Capgo-Cta-Variant')).toBe('control')
    const body = await response.text()
    expect(body).toContain('<meta name="capgo-cta-variant" content="control">')
    expect(body).toContain('<span data-cta-exp-slot="signup-primary">Get started for free</span>')
    expect(body).not.toContain('data-cta-exp-style=')
  })

  test('assigns a sticky visitor cookie on normal visits and keeps existing cookie stable', async () => {
    const first = await withCtaExperiment(new Request('https://capgo.app/'), sampleHtml(), {}, undefined, {
      cache: null,
      configOverride: DEFAULT_CTA_ROUND_CONFIG,
    })
    const setCookie = first.headers.get('Set-Cookie')
    expect(setCookie).toContain(`${EXP_VISITOR_STORAGE_KEY}=`)
    expect(setCookie).toContain('SameSite=Lax; Secure')
    expect(setCookie).not.toContain('HttpOnly')

    const existing = await withCtaExperiment(
      new Request('https://capgo.app/', { headers: { cookie: `${EXP_VISITOR_STORAGE_KEY}=visitor-stable-1234` } }),
      sampleHtml(),
      {},
      undefined,
      { cache: null, configOverride: DEFAULT_CTA_ROUND_CONFIG },
    )
    expect(existing.headers.get('Set-Cookie')).toBeNull()
    const repeat = await withCtaExperiment(
      new Request('https://capgo.app/pricing/', { headers: { cookie: `${EXP_VISITOR_STORAGE_KEY}=visitor-stable-1234` } }),
      sampleHtml(),
      {},
      undefined,
      { cache: null, configOverride: DEFAULT_CTA_ROUND_CONFIG },
    )
    expect(repeat.headers.get('X-Capgo-Cta-Variant')).toBe(existing.headers.get('X-Capgo-Cta-Variant'))
  })

  test('skips paid-ad visitors (URL, cookie, /why/), localized routes, translation origin, and disabled config', async () => {
    const cases = [
      new Request('https://capgo.app/?offer=direct'),
      new Request('https://capgo.app/?offer=trial_card'),
      new Request('https://capgo.app/why/live-updates/'),
      new Request('https://capgo.app/', {
        headers: { cookie: `capgo_attribution=${encodeURIComponent(JSON.stringify({ offer: 'direct' }))}` },
      }),
      new Request('https://capgo.app/', {
        headers: { cookie: `capgo_attribution=${encodeURIComponent(JSON.stringify({ offer: 'trial_card' }))}` },
      }),
      new Request('https://capgo.app/fr/'),
      new Request('https://capgo.app/zh/tools/ios-certificate-generator/'),
      new Request('https://capgo.app/', { headers: { 'X-Capgo-Translation-Origin': 'english' } }),
    ]

    for (const req of cases) {
      const orig = sampleHtml()
      const res = await withCtaExperiment(req, orig, {}, undefined, {
        cache: null,
        configOverride: DEFAULT_CTA_ROUND_CONFIG,
      })
      expect(res).toBe(orig)
    }

    const disabledConfig: CtaRoundConfig = { ...DEFAULT_CTA_ROUND_CONFIG, enabled: false }
    const orig = sampleHtml()
    expect(
      await withCtaExperiment(new Request('https://capgo.app/'), orig, {}, undefined, {
        cache: null,
        configOverride: disabledConfig,
      }),
    ).toBe(orig)
  })

  test('fetches remote PostHog config and falls back safely when PostHog fails', async () => {
    const remoteConfig: CtaRoundConfig = {
      enabled: true,
      roundId: 'r2',
      variants: [
        { id: 'control', weight: 1 },
        { id: 'v09', weight: 1, primaryLabel: 'Launch live updates free', style: 'emerald' },
      ],
    }
    const okFetch = (async () =>
      new Response(
        JSON.stringify({
          flags: {
            cta_reg_evolution_config: {
              enabled: true,
              metadata: { payload: JSON.stringify(remoteConfig) },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch

    const res = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v09'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: okFetch,
    })
    expect(res.headers.get('X-Capgo-Cta-Round')).toBe('r2')
    expect(res.headers.get('X-Capgo-Cta-Variant')).toBe('v09')
    expect(await res.text()).toContain('Launch live updates free')

    let failCalls = 0
    const failingFetch = (async () => {
      failCalls++
      throw new Error('network error')
    }) as unknown as typeof fetch

    resetCtaConfigBackoffForTests()
    const fallback = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v01'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: failingFetch,
    })
    expect(fallback.headers.get('X-Capgo-Cta-Round')).toBe('r1')
    expect(fallback.headers.get('X-Capgo-Cta-Variant')).toBe('v01')
    expect(failCalls).toBe(1)

    // Subsequent request during cold-failure backoff reuses fallback immediately without re-hitting upstream.
    const backedOff = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v02'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: failingFetch,
    })
    expect(backedOff.headers.get('X-Capgo-Cta-Variant')).toBe('v02')
    expect(failCalls).toBe(1)
    resetCtaConfigBackoffForTests()
  })
})
