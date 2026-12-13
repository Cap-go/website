import { describe, expect, test } from 'bun:test'
import { DEFAULT_CTA_ROUND_CONFIG, type CtaRoundConfig } from '../lib/ctaExperimentConfig'
import { resetCtaConfigBackoffForTests, withCtaExperiment } from './cta-experiment'

const sampleHtml = (status = 200) =>
  new Response(
    status === 304
      ? null
      : `<!doctype html><html lang="en"><head><title>Capgo</title></head><body>
      <a data-cta-exp-button="nav" href="/register/"><span data-cta-exp-slot="nav-primary">Start for free</span></a>
      <a data-cta-exp-button="signup" href="/register/"><span data-trial-copy><span data-cta-exp-slot="signup-primary">Get started for free</span></span><span data-direct-copy>Start shipping now</span></a>
      <p><span data-trial-copy><span data-cta-exp-slot="signup-note">14-day free trial. No credit card required</span></span></p>
      <a data-cta-exp-button="pricing" href="/register/"><span data-cta-exp-slot="pricing-primary">Start 14-day free trial</span></a>
      <button type="submit"><span data-cta-exp-slot="register-submit">Create account</span></button>
    </body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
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
    expect(setCookie).toContain('capgo_cta_vid=')
    expect(setCookie).toContain('SameSite=Lax; HttpOnly; Secure')

    const existing = await withCtaExperiment(new Request('https://capgo.app/', { headers: { cookie: 'capgo_cta_vid=visitor-stable-1234' } }), sampleHtml(), {}, undefined, {
      cache: null,
      configOverride: DEFAULT_CTA_ROUND_CONFIG,
    })
    expect(existing.headers.get('Set-Cookie')).toBeNull()
    const repeat = await withCtaExperiment(new Request('https://capgo.app/pricing/', { headers: { cookie: 'capgo_cta_vid=visitor-stable-1234' } }), sampleHtml(), {}, undefined, {
      cache: null,
      configOverride: DEFAULT_CTA_ROUND_CONFIG,
    })
    expect(repeat.headers.get('X-Capgo-Cta-Variant')).toBe(existing.headers.get('X-Capgo-Cta-Variant'))
  })

  test('skips paid-ad cookies, localized routes, translation origin, 304 responses, and disabled config', async () => {
    const passThroughCases = [
      new Request('https://capgo.app/', {
        headers: { cookie: `capgo_attribution=${encodeURIComponent(JSON.stringify({ offer: 'direct' }))}` },
      }),
      new Request('https://capgo.app/', {
        headers: { cookie: `capgo_attribution=${encodeURIComponent(JSON.stringify({ offer: 'trial_card' }))}` },
      }),
      new Request('https://capgo.app/pricing/', { headers: { cookie: 'capgo_cta_excl=1' } }),
      new Request('https://capgo.app/fr/'),
      new Request('https://capgo.app/zh/tools/ios-certificate-generator/'),
      new Request('https://capgo.app/', { headers: { 'X-Capgo-Translation-Origin': 'english' } }),
    ]

    for (const req of passThroughCases) {
      const orig = sampleHtml()
      const res = await withCtaExperiment(req, orig, {}, undefined, {
        cache: null,
        configOverride: DEFAULT_CTA_ROUND_CONFIG,
      })
      expect(res).toBe(orig)
    }

    const notModified = sampleHtml(304)
    expect(
      await withCtaExperiment(new Request('https://capgo.app/'), notModified, {}, undefined, {
        cache: null,
        configOverride: DEFAULT_CTA_ROUND_CONFIG,
      }),
    ).toBe(notModified)

    const disabledConfig: CtaRoundConfig = { ...DEFAULT_CTA_ROUND_CONFIG, enabled: false }
    const orig = sampleHtml()
    expect(
      await withCtaExperiment(new Request('https://capgo.app/'), orig, {}, undefined, {
        cache: null,
        configOverride: disabledConfig,
      }),
    ).toBe(orig)
  })

  test('persists exclusion cookie for ?offer=trial_card, ?offer=direct, /why/, and localized paid landings across subsequent pages', async () => {
    for (const url of [
      'https://capgo.app/?offer=trial_card',
      'https://capgo.app/?offer=direct',
      'https://capgo.app/why/live-updates/',
      'https://capgo.app/fr/?offer=trial_card',
      'https://capgo.app/fr/why/live-updates/',
    ]) {
      const res = await withCtaExperiment(new Request(url), sampleHtml(), {}, undefined, {
        cache: null,
        configOverride: DEFAULT_CTA_ROUND_CONFIG,
      })
      expect(res.headers.get('X-Capgo-Cta-Variant')).toBeNull()
      expect(res.headers.get('Set-Cookie')).toContain('capgo_cta_excl=1;')
      expect(res.headers.get('Cache-Control')).toBe('private, no-store')
      expect(await res.text()).not.toContain('capgo-cta-variant')
    }
  })

  test('stale cache disables immediately when remote flag is deleted and backs off without extending stale TTL on outage', async () => {
    const store = new Map<string, Response>()
    const puts: Array<{ url: string; cacheControl: string | null }> = []
    const mockCache = {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => {
        puts.push({ url: req.url, cacheControl: res.headers.get('Cache-Control') })
        store.set(req.url, res.clone())
      },
    } as unknown as Cache

    const staleUrl = 'https://capgo.app/__internal/cta-experiment-config?stale'
    store.set(
      staleUrl,
      new Response(JSON.stringify(DEFAULT_CTA_ROUND_CONFIG), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
      }),
    )

    // Transient error serves staleConfig and caches only freshKey for 30s without renewing staleKey.
    resetCtaConfigBackoffForTests()
    let calls = 0
    const failingFetch = (async () => {
      calls++
      throw new Error('upstream down')
    }) as unknown as typeof fetch

    const res1 = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v03'), sampleHtml(), {}, undefined, {
      cache: mockCache,
      fetchImpl: failingFetch,
    })
    expect(res1.headers.get('X-Capgo-Cta-Variant')).toBe('v03')
    expect(calls).toBe(1)
    expect(puts).toEqual([{ url: 'https://capgo.app/__internal/cta-experiment-config', cacheControl: 'public, max-age=30' }])

    // Clear fresh cache + backoff, then simulate deleted flag in valid PostHog response -> disables immediately.
    store.delete('https://capgo.app/__internal/cta-experiment-config')
    resetCtaConfigBackoffForTests()
    const deletedFlagFetch = (async () =>
      new Response(JSON.stringify({ flags: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch

    const orig = sampleHtml()
    const res2 = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v03'), orig, {}, undefined, {
      cache: mockCache,
      fetchImpl: deletedFlagFetch,
    })
    expect(res2).toBe(orig)
    resetCtaConfigBackoffForTests()
  })

  test('fetches remote PostHog config, respects remote kill switch, and fails closed with backoff on cold failure', async () => {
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

    resetCtaConfigBackoffForTests()
    const res = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v09'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: okFetch,
    })
    expect(res.headers.get('X-Capgo-Cta-Round')).toBe('r2')
    expect(res.headers.get('X-Capgo-Cta-Variant')).toBe('v09')
    expect(await res.text()).toContain('Launch live updates free')

    // Remote kill switch disables the experiment cleanly
    const killFetch = (async () =>
      new Response(
        JSON.stringify({
          flags: {
            cta_reg_evolution_config: { enabled: false, metadata: { payload: null } },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch
    const origKill = sampleHtml()
    expect(
      await withCtaExperiment(new Request('https://capgo.app/?cta_override=v09'), origKill, {}, undefined, {
        cache: null,
        fetchImpl: killFetch,
      }),
    ).toBe(origKill)

    // Cold-cache fetch failure fails closed (untouched CTA copy, unavailable status meta) and backs off subsequent requests
    let failCalls = 0
    const failingFetch = (async () => {
      failCalls++
      throw new Error('network error')
    }) as unknown as typeof fetch

    resetCtaConfigBackoffForTests()
    const resFail1 = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v01'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: failingFetch,
    })
    expect(resFail1.headers.get('X-Capgo-Cta-Variant')).toBeNull()
    expect(resFail1.headers.get('Set-Cookie')).toBeNull()
    expect(resFail1.headers.get('Cache-Control')).toBe('private, no-store')
    const failBody1 = await resFail1.text()
    expect(failBody1).toContain('<meta name="capgo-cta-status" content="unavailable">')
    expect(failBody1).toContain('<span data-cta-exp-slot="signup-primary">Get started for free</span>')
    expect(failCalls).toBe(1)

    const resFail2 = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v02'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: failingFetch,
    })
    expect(resFail2.headers.get('X-Capgo-Cta-Variant')).toBeNull()
    expect(resFail2.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await resFail2.text()).toContain('<meta name="capgo-cta-status" content="unavailable">')
    expect(failCalls).toBe(1)

    // PostHog 200 quota-limited or failed-evaluation responses are treated as transient unavailability, not disabled.
    for (const payload of [
      { flags: {}, quotaLimited: ['feature_flags'] },
      { flags: { cta_reg_evolution_config: { enabled: false, failed: true } }, errorsWhileComputingFlags: true },
    ]) {
      resetCtaConfigBackoffForTests()
      const degradedFetch = (async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch
      const degradedRes = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v03'), sampleHtml(), {}, undefined, {
        cache: null,
        fetchImpl: degradedFetch,
      })
      expect(degradedRes.headers.get('X-Capgo-Cta-Variant')).toBeNull()
      expect(await degradedRes.text()).toContain('<meta name="capgo-cta-status" content="unavailable">')
    }
    resetCtaConfigBackoffForTests()
  })

  test('does not share config refresh promises across requests so a cancelled first fetch never hangs later requests', async () => {
    resetCtaConfigBackoffForTests()
    let callCount = 0
    const fetchWithCancelledFirst = (async () => {
      callCount++
      if (callCount === 1) {
        // Simulate a cancelled request whose I/O promise never settles in workerd.
        return new Promise<Response>(() => {})
      }
      return new Response(
        JSON.stringify({
          flags: {
            cta_reg_evolution_config: {
              enabled: true,
              metadata: { payload: JSON.stringify(DEFAULT_CTA_ROUND_CONFIG) },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    // Start first request without awaiting it (simulating client cancellation mid-fetch).
    void withCtaExperiment(new Request('https://capgo.app/?cta_override=v03'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: fetchWithCancelledFirst,
    })

    // Second request must complete independently instead of hanging on the first request's promise.
    const second = await withCtaExperiment(new Request('https://capgo.app/?cta_override=v03'), sampleHtml(), {}, undefined, {
      cache: null,
      fetchImpl: fetchWithCancelledFirst,
    })
    expect(callCount).toBe(2)
    expect(second.headers.get('X-Capgo-Cta-Variant')).toBe('v03')
  })
})
