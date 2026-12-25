import { describe, expect, test } from 'bun:test'
import { PRICING_EXP_FLAG_KEY } from '../lib/modularPricing'
import { isPricingExperimentPath, resetPricingExpBackoffForTests, withPricingExperiment } from './pricing-experiment'

const samplePricingHtml = (status = 200) =>
  new Response(
    status === 304
      ? null
      : `<!doctype html><html lang="en"><head><title>Capgo | Pricing</title></head><body>
      <div class="product-hero" data-pricing-exp-root data-pricing-exp="control">
        <h1><span data-trial-copy>Plans that scale with your business</span><span data-direct-copy>Start your 14-day free trial</span></h1>
        <div data-pricing-exp-only="modular_pricing" hidden><p>Scale your usage independently</p></div>
        <section id="modular-addons-builder-wrap" data-pricing-exp-only="modular_pricing" hidden><section id="modular-addons-builder">Builder</section></section>
      </div>
    </body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

describe('withPricingExperiment', () => {
  test('scopes strictly to /pricing/ and localized /*/pricing/ routes', () => {
    expect(isPricingExperimentPath('/pricing/')).toBe(true)
    expect(isPricingExperimentPath('/pricing')).toBe(true)
    expect(isPricingExperimentPath('/fr/pricing/')).toBe(true)
    expect(isPricingExperimentPath('/ja/pricing')).toBe(true)
    expect(isPricingExperimentPath('/')).toBe(false)
    expect(isPricingExperimentPath('/register/')).toBe(false)
    expect(isPricingExperimentPath('/pricing.md')).toBe(false)
    expect(isPricingExperimentPath('/pricing/enterprise/')).toBe(false)
  })

  test('supports ?pricing_exp=modular_pricing and ?pricing_exp=control query overrides deterministically without calling PostHog', async () => {
    let called = false
    const forbiddenFetch = (async () => {
      called = true
      throw new Error('should not call PostHog on override')
    }) as unknown as typeof fetch

    const treatmentRes = await withPricingExperiment(
      new Request('https://capgo.app/pricing/?pricing_exp=modular_pricing', {
        headers: { 'user-agent': 'Mozilla/5.0 HeadlessChrome/125.0' },
      }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: forbiddenFetch },
    )
    expect(called).toBe(false)
    expect(treatmentRes.headers.get('X-Capgo-Pricing-Exp')).toBe('modular_pricing')
    expect(treatmentRes.headers.get('Cache-Control')).toBe('private, no-store')
    expect(treatmentRes.headers.get('Set-Cookie')).toBeNull()
    const treatmentBody = await treatmentRes.text()
    expect(treatmentBody).toContain('<meta name="capgo-pricing-exp-variant" content="modular_pricing">')
    expect(treatmentBody).toContain('data-pricing-exp="modular_pricing"')
    expect(treatmentBody).not.toContain('data-pricing-exp-only="modular_pricing" hidden')
    // OfferText / paid-ad disclosures remain 100% intact
    expect(treatmentBody).toContain('<span data-direct-copy>Start your 14-day free trial</span>')

    const controlRes = await withPricingExperiment(
      new Request('https://capgo.app/fr/pricing/?pricing_exp=control'),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: forbiddenFetch },
    )
    expect(controlRes.headers.get('X-Capgo-Pricing-Exp')).toBe('control')
    const controlBody = await controlRes.text()
    expect(controlBody).toContain('<meta name="capgo-pricing-exp-variant" content="control">')
    expect(controlBody).toContain('data-pricing-exp="control"')
    expect(controlBody).toContain('data-pricing-exp-only="modular_pricing" hidden')
  })

  test('evaluates PostHog flags/?v=2, sets sticky capgo_pricing_vid cookie, and caches per-visitor decision for 60s', async () => {
    resetPricingExpBackoffForTests()
    const store = new Map<string, Response>()
    const mockCache = {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => {
        store.set(req.url, res.clone())
      },
    } as unknown as Cache

    let calls = 0
    const seenDistinctIds: string[] = []
    const okFetch = (async (_url: string, init?: RequestInit) => {
      calls++
      const body = JSON.parse(String(init?.body ?? '{}')) as { distinct_id?: string }
      if (body.distinct_id) seenDistinctIds.push(body.distinct_id)
      return new Response(
        JSON.stringify({
          flags: {
            [PRICING_EXP_FLAG_KEY]: { enabled: true, variant: 'modular_pricing', failed: false },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const first = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Safari/605.1.15' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: mockCache, fetchImpl: okFetch },
    )
    expect(calls).toBe(1)
    expect(first.headers.get('X-Capgo-Pricing-Exp')).toBe('modular_pricing')
    const setCookie = first.headers.get('Set-Cookie')
    expect(setCookie).toContain('capgo_pricing_vid=')
    expect(setCookie).toContain('Max-Age=7776000; SameSite=Lax; HttpOnly; Secure')

    const vid = seenDistinctIds[0]
    expect(vid).toBeTruthy()

    // Second request with the same sticky cookie reads from 60s Worker cache without calling PostHog
    const second = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', {
        headers: {
          'user-agent': 'Mozilla/5.0 Safari/605.1.15',
          cookie: `capgo_pricing_vid=${vid}`,
        },
      }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: mockCache, fetchImpl: okFetch },
    )
    expect(calls).toBe(1)
    expect(second.headers.get('X-Capgo-Pricing-Exp')).toBe('modular_pricing')
    expect(second.headers.get('Set-Cookie')).toBeNull()
  })

  test('fails closed to untouched control on bots, disabled flag, non-pricing paths, translation origin, 304, and disabled env', async () => {
    resetPricingExpBackoffForTests()
    let calls = 0
    const mockFetch = (async () => {
      calls++
      return new Response(JSON.stringify({ flags: { [PRICING_EXP_FLAG_KEY]: { enabled: false } } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as unknown as typeof fetch

    const passthroughRequests = [
      new Request('https://capgo.app/'),
      new Request('https://capgo.app/register/'),
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } }),
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'GPTBot/1.0' } }),
      new Request('https://capgo.app/pricing/', { headers: { 'X-Capgo-Translation-Origin': 'english' } }),
    ]
    for (const req of passthroughRequests) {
      const orig = samplePricingHtml()
      const res = await withPricingExperiment(req, orig, {}, undefined, { cache: null, fetchImpl: mockFetch })
      expect(res).toBe(orig)
    }
    expect(calls).toBe(0)

    // Env kill switch
    const origEnvDisabled = samplePricingHtml()
    expect(
      await withPricingExperiment(new Request('https://capgo.app/pricing/?pricing_exp=modular_pricing'), origEnvDisabled, { PRICING_EXP_DISABLED: '1' }),
    ).toBe(origEnvDisabled)

    // 304 Not Modified
    const notModified = samplePricingHtml(304)
    expect(await withPricingExperiment(new Request('https://capgo.app/pricing/'), notModified, {}, undefined, { cache: null, fetchImpl: mockFetch })).toBe(notModified)

    // PostHog disabled flag -> passes through untouched response (no meta tag, no exposure)
    const origFlagOff = samplePricingHtml()
    const resFlagOff = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      origFlagOff,
      {},
      undefined,
      { cache: null, fetchImpl: mockFetch },
    )
    expect(calls).toBe(1)
    expect(resFlagOff).toBe(origFlagOff)
  })

  test('fails closed with unavailable meta tag and 30s backoff on PostHog outage, timeout, or quota limit', async () => {
    resetPricingExpBackoffForTests()
    let failCalls = 0
    const failingFetch = (async () => {
      failCalls++
      throw new Error('timeout')
    }) as unknown as typeof fetch

    const res1 = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: failingFetch },
    )
    expect(failCalls).toBe(1)
    expect(res1.headers.get('X-Capgo-Pricing-Exp')).toBeNull()
    expect(res1.headers.get('Set-Cookie')).toBeNull()
    expect(res1.headers.get('Cache-Control')).toBe('private, no-store')
    const body1 = await res1.text()
    expect(body1).toContain('<meta name="capgo-pricing-exp-status" content="unavailable">')
    expect(body1).toContain('data-pricing-exp-only="modular_pricing" hidden')

    // Backoff prevents hammering PostHog during outage
    const res2 = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: failingFetch },
    )
    expect(failCalls).toBe(1)
    expect(await res2.text()).toContain('<meta name="capgo-pricing-exp-status" content="unavailable">')

    // Quota limited response also treated as transient unavailability
    resetPricingExpBackoffForTests()
    const quotaFetch = (async () =>
      new Response(JSON.stringify({ flags: {}, quotaLimited: ['feature_flags'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch
    const quotaRes = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: quotaFetch },
    )
    expect(await quotaRes.text()).toContain('<meta name="capgo-pricing-exp-status" content="unavailable">')
    resetPricingExpBackoffForTests()
  })
})
