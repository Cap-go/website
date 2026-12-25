import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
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
    expect(treatmentBody).toContain('<meta name="capgo-pricing-exp-status" content="override">')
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
    expect(controlBody).toContain('<meta name="capgo-pricing-exp-status" content="override">')
    expect(controlBody).toContain('<meta name="capgo-pricing-exp-variant" content="control">')
    expect(controlBody).toContain('data-pricing-exp="control"')
    expect(controlBody).toContain('data-pricing-exp-only="modular_pricing" hidden')

    // Idempotency: an already-processed response with X-Capgo-Pricing-Exp is passed through untouched
    const alreadyTagged = new Response(controlBody, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Capgo-Pricing-Exp': 'control' },
    })
    expect(
      await withPricingExperiment(
        new Request('https://capgo.app/fr/pricing/?pricing_exp=modular_pricing'),
        alreadyTagged,
        {},
        undefined,
        { cache: null, fetchImpl: forbiddenFetch },
      ),
    ).toBe(alreadyTagged)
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

  test.each(['modular_pricing', 'control'])('keeps the %s decision but does not mark a page without treatment markup', async (variant) => {
    resetPricingExpBackoffForTests()
    // A translation cached before the experiment. The selector text in a script is not treatment markup.
    const staleHtml = `<!doctype html><html lang="fr"><head><title>Tarifs</title></head><body><div data-pricing-exp-root data-pricing-exp="control">Forfaits</div><script>document.querySelectorAll('[data-pricing-exp-only="modular_pricing"]')</script></body></html>`
    let calls = 0
    const variantFetch = (async () => {
      calls++
      return Response.json({ flags: { [PRICING_EXP_FLAG_KEY]: { enabled: true, variant, failed: false } } })
    }) as unknown as typeof fetch
    const visit = (query = '') =>
      withPricingExperiment(
        new Request(`https://capgo.app/fr/pricing/${query}`, { headers: { 'user-agent': 'Mozilla/5.0 Safari/605.1.15' } }),
        new Response(staleHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
        {},
        undefined,
        { cache: null, fetchImpl: variantFetch },
      )

    const assigned = await visit()
    expect(calls).toBe(1)
    expect(assigned.headers.get('X-Capgo-Pricing-Exp')).toBe(variant)
    expect(assigned.headers.get('Cache-Control')).toBe('private, no-store')
    expect(assigned.headers.get('Set-Cookie')).toContain('capgo_pricing_vid=')
    expect(await assigned.text()).toBe(staleHtml)

    // A QA override keeps its status, so the page still records nothing.
    const override = await (await visit(`?pricing_exp=${variant}`)).text()
    expect(override).toContain('<meta name="capgo-pricing-exp-status" content="override">')
    expect(override).not.toContain('capgo-pricing-exp-variant')
    expect(override).toContain('data-pricing-exp="control"')
  })

  test('marks an assigned control page that has the treatment markup', async () => {
    resetPricingExpBackoffForTests()
    const controlFetch = (async () =>
      Response.json({ flags: { [PRICING_EXP_FLAG_KEY]: { enabled: true, variant: 'control', failed: false } } })) as unknown as typeof fetch
    const response = await withPricingExperiment(
      new Request('https://capgo.app/fr/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Safari/605.1.15' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: controlFetch },
    )
    const body = await response.text()
    expect(body).toContain('<meta name="capgo-pricing-exp-variant" content="control">')
    expect(body).toContain('data-pricing-exp-only="modular_pricing" hidden')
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

    // Env kill switch on non-pricing route or translation origin still returns untouched response
    const origNonPricingDisabled = samplePricingHtml()
    expect(await withPricingExperiment(new Request('https://capgo.app/'), origNonPricingDisabled, { PRICING_EXP_DISABLED: '1' })).toBe(origNonPricingDisabled)
    const origTranslationDisabled = samplePricingHtml()
    expect(
      await withPricingExperiment(
        new Request('https://capgo.app/pricing/?pricing_exp=modular_pricing', { headers: { 'X-Capgo-Translation-Origin': 'english' } }),
        origTranslationDisabled,
        { PRICING_EXP_DISABLED: '1' },
      ),
    ).toBe(origTranslationDisabled)

    // Env kill switch on /pricing/ emits explicit disabled marker + control variant even with ?pricing_exp=modular_pricing
    const resEnvDisabled = await withPricingExperiment(
      new Request('https://capgo.app/pricing/?pricing_exp=modular_pricing'),
      samplePricingHtml(),
      { PRICING_EXP_DISABLED: '1' },
      undefined,
      { cache: null, fetchImpl: mockFetch },
    )
    expect(calls).toBe(0)
    expect(resEnvDisabled.headers.get('X-Capgo-Pricing-Exp')).toBe('disabled')
    expect(resEnvDisabled.headers.get('Cache-Control')).toBe('private, no-store')
    expect(resEnvDisabled.headers.get('Set-Cookie')).toBeNull()
    const envDisabledBody = await resEnvDisabled.text()
    expect(envDisabledBody).toContain('<meta name="capgo-pricing-exp-status" content="disabled">')
    expect(envDisabledBody).toContain('<meta name="capgo-pricing-exp-variant" content="control">')
    expect(envDisabledBody).toContain('data-pricing-exp="control"')
    expect(envDisabledBody).toContain('data-pricing-exp-only="modular_pricing" hidden')

    // 304 Not Modified
    const notModified = samplePricingHtml(304)
    expect(await withPricingExperiment(new Request('https://capgo.app/pricing/'), notModified, {}, undefined, { cache: null, fetchImpl: mockFetch })).toBe(notModified)

    // PostHog disabled flag -> emits explicit disabled marker + control variant (no exposure, keeps hidden)
    // AND sets sticky capgo_pricing_vid cookie + private, no-store so partial rollouts don't re-randomize repeat visitors.
    const resFlagOff = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: mockFetch },
    )
    expect(calls).toBe(1)
    expect(resFlagOff.headers.get('X-Capgo-Pricing-Exp')).toBe('disabled')
    expect(resFlagOff.headers.get('Cache-Control')).toBe('private, no-store')
    expect(resFlagOff.headers.get('Set-Cookie')).toContain('capgo_pricing_vid=')
    const flagOffBody = await resFlagOff.text()
    expect(flagOffBody).toContain('<meta name="capgo-pricing-exp-status" content="disabled">')
    expect(flagOffBody).toContain('<meta name="capgo-pricing-exp-variant" content="control">')
    expect(flagOffBody).toContain('data-pricing-exp-only="modular_pricing" hidden')
  })

  test('sets sticky capgo_pricing_vid on PostHog flag-evaluated disabled responses so partial rollouts reuse the same distinct_id', async () => {
    resetPricingExpBackoffForTests()
    const seenDistinctIds: string[] = []
    const partialRolloutFetch = (async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { distinct_id?: string }
      if (body.distinct_id) seenDistinctIds.push(body.distinct_id)
      return new Response(JSON.stringify({ flags: { [PRICING_EXP_FLAG_KEY]: { enabled: false } } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as unknown as typeof fetch

    const first = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: partialRolloutFetch },
    )
    expect(first.headers.get('X-Capgo-Pricing-Exp')).toBe('disabled')
    expect(first.headers.get('Cache-Control')).toBe('private, no-store')
    const setCookie = first.headers.get('Set-Cookie')
    expect(setCookie).toContain('capgo_pricing_vid=')
    expect(setCookie).toContain('Max-Age=7776000; SameSite=Lax; HttpOnly; Secure')

    const vid = setCookie?.match(/capgo_pricing_vid=([^;]+)/)?.[1]
    expect(vid).toBe(seenDistinctIds[0])

    const second = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', {
        headers: {
          'user-agent': 'Mozilla/5.0 Chrome/125.0',
          cookie: `capgo_pricing_vid=${vid}`,
        },
      }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: partialRolloutFetch },
    )
    expect(second.headers.get('X-Capgo-Pricing-Exp')).toBe('disabled')
    expect(second.headers.get('Set-Cookie')).toBeNull()
    expect(seenDistinctIds).toEqual([vid!, vid!])
  })

  test('the kill switch also marks register pages, which stay untouched while the experiment runs', async () => {
    const forbiddenFetch = (() => {
      throw new Error('register pages never evaluate the flag')
    }) as unknown as typeof fetch
    const visit = (path: string, env = {}, headers = {}) => {
      const page = samplePricingHtml()
      const request = new Request(`https://capgo.app${path}`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0', ...headers } })
      return withPricingExperiment(request, page, env, undefined, { cache: null, fetchImpl: forbiddenFetch }).then((res) => ({ page, res }))
    }
    for (const path of ['/register/?pricing_exp=modular_pricing&scale=growth', '/fr/register/']) {
      const running = await visit(path)
      expect(running.res).toBe(running.page)
      const stopped = await visit(path, { PRICING_EXP_DISABLED: '1' })
      expect(await stopped.res.text()).toContain('<meta name="capgo-pricing-exp-status" content="disabled">')
      expect(stopped.res.headers.get('Cache-Control')).toBe('private, no-store')
      const origin = await visit(path, { PRICING_EXP_DISABLED: '1' }, { 'X-Capgo-Translation-Origin': 'english' })
      expect(origin.res).toBe(origin.page)
    }
  })

  test('pricing.astro inline fallback respects PRICING_EXP_DISABLED=1 and restricts client fallback to preview hosts', async () => {
    const pricingAstro = readFileSync(new URL('../pages/pricing.astro', import.meta.url), 'utf8')
    const inlineScript = pricingAstro.split('<script is:inline>')[1]?.split('</script>')[0] ?? ''
    expect(inlineScript).toContain('capgo-pricing-exp-status')

    function runInlineScriptOnHtml(html: string, urlString: string) {
      const parsedUrl = new URL(urlString)
      const metaMatch = (name: string) => {
        const match = html.match(new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]+)"`, 'i'))
        return match ? { content: match[1], getAttribute: (attr: string) => (attr === 'content' ? match[1] : null) } : null
      }
      let rootVariant = html.match(/data-pricing-exp="([^"]+)"/)?.[1] ?? 'control'
      const hiddenEls = [{ hidden: html.includes('data-pricing-exp-only="modular_pricing" hidden'), removeAttribute(attr: string) { if (attr === 'hidden') this.hidden = false } }]
      runInNewContext(inlineScript, {
        window: { location: { hostname: parsedUrl.hostname, search: parsedUrl.search } },
        URLSearchParams,
        document: {
          querySelector: (selector: string) => {
            const metaSelector = selector.match(/^meta\[name="(.+)"\]$/)
            if (metaSelector) return metaMatch(metaSelector[1])
            if (selector === '[data-pricing-exp-root]') {
              return { setAttribute: (name: string, value: string) => { if (name === 'data-pricing-exp') rootVariant = value } }
            }
            return null
          },
          querySelectorAll: (selector: string) => (selector === '[data-pricing-exp-only="modular_pricing"]' ? hiddenEls : []),
        },
      })
      return { rootVariant, hidden: hiddenEls[0].hidden }
    }

    // 1. Production with PRICING_EXP_DISABLED=1 + ?pricing_exp=modular_pricing stays on control
    const disabledProdRes = await withPricingExperiment(
      new Request('https://capgo.app/pricing/?pricing_exp=modular_pricing'),
      samplePricingHtml(),
      { PRICING_EXP_DISABLED: '1' },
    )
    expect(runInlineScriptOnHtml(await disabledProdRes.text(), 'https://capgo.app/pricing/?pricing_exp=modular_pricing')).toEqual({
      rootVariant: 'control',
      hidden: true,
    })

    // 2. Even on *.workers.dev preview host, PRICING_EXP_DISABLED=1 keeps control
    const disabledPreviewRes = await withPricingExperiment(
      new Request('https://capgo-web.example.workers.dev/pricing/?pricing_exp=modular_pricing'),
      samplePricingHtml(),
      { PRICING_EXP_DISABLED: '1' },
    )
    expect(runInlineScriptOnHtml(await disabledPreviewRes.text(), 'https://capgo-web.example.workers.dev/pricing/?pricing_exp=modular_pricing')).toEqual({
      rootVariant: 'control',
      hidden: true,
    })

    // 3. Production host without Worker meta tags cannot be overridden by client fallback
    const rawHtml = await samplePricingHtml().text()
    expect(runInlineScriptOnHtml(rawHtml, 'https://capgo.app/pricing/?pricing_exp=modular_pricing')).toEqual({
      rootVariant: 'control',
      hidden: true,
    })

    expect(runInlineScriptOnHtml(rawHtml, 'https://pr-1-capgo-website.example.workers.dev/pricing/?pricing_exp=modular_pricing').hidden).toBe(true)
    expect(runInlineScriptOnHtml(rawHtml, 'https://localhost.example.com/pricing/?pricing_exp=modular_pricing').hidden).toBe(true)

    // 4. Local Astro preview host (no Worker) allows ?pricing_exp=modular_pricing fallback
    expect(runInlineScriptOnHtml(rawHtml, 'http://localhost:4321/pricing/?pricing_exp=modular_pricing')).toEqual({
      rootVariant: 'modular_pricing',
      hidden: false,
    })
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

    // Unrecognized variant string fails closed to unavailable without emitting an active control exposure
    resetPricingExpBackoffForTests()
    const unknownVariantFetch = (async () =>
      new Response(JSON.stringify({ flags: { [PRICING_EXP_FLAG_KEY]: { enabled: true, variant: 'unexpected_variant' } } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch
    const unknownRes = await withPricingExperiment(
      new Request('https://capgo.app/pricing/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/125.0' } }),
      samplePricingHtml(),
      {},
      undefined,
      { cache: null, fetchImpl: unknownVariantFetch },
    )
    const unknownBody = await unknownRes.text()
    expect(unknownBody).toContain('<meta name="capgo-pricing-exp-status" content="unavailable">')
    expect(unknownBody).not.toContain('capgo-pricing-exp-variant')
    resetPricingExpBackoffForTests()
  })
})
