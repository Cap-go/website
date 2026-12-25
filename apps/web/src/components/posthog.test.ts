import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const posthogScript = () =>
  readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8')
    .split('<script is:inline>')[1]
    .split('</script>')[0]

type MockPostHogClient = {
  unregister: (key: string) => void
  register: (props: Record<string, unknown>) => void
  capture: (event: string, props?: Record<string, unknown>) => void
}

type PostHogStub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
  capture: (event: string, props?: Record<string, unknown>) => void
  _i: [string, { loaded: (client: MockPostHogClient) => void }][]
}

function createMockPostHogClient(
  initialProperties: Record<string, unknown> = {},
  onCapture?: (event: string, props?: Record<string, unknown>) => void,
) {
  const properties: Record<string, unknown> = { ...initialProperties }
  const events: Array<Record<string, unknown>> = []
  const ph: MockPostHogClient = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      onCapture?.(event, props)
      events.push({ event, ...properties, ...props })
    },
  }
  return { ph, properties, events }
}

function bootPosthogStub(
  options: {
    metas?: Record<string, string>
    storage?: Map<string, string>
    documentStub?: { cookie: string }
    pathname?: string
    failSetItem?: boolean
    failGetItem?: boolean
  } = {},
) {
  const metas = options.metas ?? {}
  const storage = options.storage
  const documentStub = options.documentStub ?? { cookie: '' }
  const windowStub = {
    capgoThirdParty: { load() {} },
    location: { hostname: 'capgo.app', protocol: 'https:', ...(options.pathname !== undefined ? { pathname: options.pathname } : {}) },
    posthog: [] as unknown as PostHogStub,
  }
  runInNewContext(posthogScript(), {
    window: windowStub,
    ...(storage
      ? {
          sessionStorage: {
            getItem: (k: string) => {
              if (options.failGetItem) throw new Error('SecurityError')
              return storage.get(k) ?? null
            },
            setItem: (k: string, v: string) => {
              if (options.failSetItem) throw new Error('QuotaExceededError')
              storage.set(k, v)
            },
            removeItem: (k: string) => storage.delete(k),
          },
        }
      : {}),
    document: {
      get cookie() {
        return documentStub.cookie
      },
      set cookie(value: string) {
        documentStub.cookie = value
      },
      documentElement: { hasAttribute: () => false },
      querySelector: (selector: string) => {
        const match = selector.match(/^meta\[name="(.+)"\]$/)
        return match && metas[match[1]] ? { content: metas[match[1]] } : null
      },
    },
    get posthog() {
      return windowStub.posthog
    },
  })
  return windowStub.posthog
}

function replayStub(stub: PostHogStub, ph: MockPostHogClient, order: 'loaded-first' | 'stub-first' = 'loaded-first') {
  const flushStub = () => {
    for (const [method, ...args] of stub) {
      ;(ph[method] as (...a: unknown[]) => void)(...args)
    }
  }
  if (order === 'stub-first') {
    flushStub()
    stub._i[0][1].loaded(ph)
  } else {
    stub._i[0][1].loaded(ph)
    flushStub()
  }
}

test('returning visitors lose the retired registration labels before queued signups and the first pageview', () => {
  const stub = bootPosthogStub()
  stub.capture('user_signed_up')
  const active = '$feature/unrelated'
  const { ph, events } = createMockPostHogClient({
    [active]: 'control',
    '$feature/reg_tools_cloud_build_cta': 'treatment',
    '$feature/reg_password_instant_assist': 'treatment',
    '$feature/cta_reg_experiment': 'v01',
    cta_exp_round: 'r1',
    cta_exp_variant: 'v01',
  })
  replayStub(stub, ph, 'stub-first')
  expect(events).toEqual([
    { event: 'user_signed_up', [active]: 'control' },
    { event: '$pageview', [active]: 'control' },
  ])
})

test('captures CTA exposure in loaded before stub replay and commits dedup only after capture', () => {
  const storage = new Map<string, string>()
  const stub = bootPosthogStub({
    metas: { 'capgo-cta-round': 'r1', 'capgo-cta-variant': 'v03' },
    storage,
  })
  // Simulate a fast signup queued on the stub before array.js finishes loading.
  stub.capture('user_signed_up', { signup_confirmation: 'client' })
  // Session deduplication must NOT be committed while array.js has not loaded yet.
  expect(storage.get('capgo_cta_exposed:r1:v03')).toBeUndefined()

  let markerAtExposureCapture: string | undefined = 'not-called'
  const { ph, events } = createMockPostHogClient({}, (event) => {
    if (event === '$feature_flag_called') {
      markerAtExposureCapture = storage.get('capgo_cta_exposed:r1:v03')
    }
  })
  // Model posthog-js@1.458.10 bootstrap order: config.loaded(ph) runs BEFORE _execute_array(stub).
  replayStub(stub, ph, 'loaded-first')
  expect(markerAtExposureCapture).toBeUndefined()
  expect(storage.get('capgo_cta_exposed:r1:v03')).toBe('1')

  expect(events).toEqual([
    {
      event: '$feature_flag_called',
      '$feature/cta_reg_experiment': 'v03',
      cta_exp_round: 'r1',
      cta_exp_variant: 'v03',
      $feature_flag: 'cta_reg_experiment',
      $feature_flag_response: 'v03',
    },
    {
      event: '$pageview',
      '$feature/cta_reg_experiment': 'v03',
      cta_exp_round: 'r1',
      cta_exp_variant: 'v03',
    },
    {
      event: 'user_signed_up',
      '$feature/cta_reg_experiment': 'v03',
      cta_exp_round: 'r1',
      cta_exp_variant: 'v03',
      signup_confirmation: 'client',
    },
  ])
})

test('preserves prior CTA super-properties when Worker marks config transiently unavailable', () => {
  const stub = bootPosthogStub({ metas: { 'capgo-cta-status': 'unavailable' } })
  stub.capture('user_signed_up', { signup_confirmation: 'client' })
  const { ph, events } = createMockPostHogClient({
    '$feature/cta_reg_experiment': 'v03',
    cta_exp_round: 'r1',
    cta_exp_variant: 'v03',
  })
  replayStub(stub, ph, 'loaded-first')
  expect(events).toEqual([
    {
      event: '$pageview',
      '$feature/cta_reg_experiment': 'v03',
      cta_exp_round: 'r1',
      cta_exp_variant: 'v03',
    },
    {
      event: 'user_signed_up',
      '$feature/cta_reg_experiment': 'v03',
      cta_exp_round: 'r1',
      cta_exp_variant: 'v03',
      signup_confirmation: 'client',
    },
  ])
})

test('captures pricing-decoupled-web-exp exposure once per session and preserves super-properties on downstream pages', () => {
  const storage = new Map<string, string>()
  let markerAtExposureCapture: string | undefined = 'not-called'
  const { ph, events } = createMockPostHogClient({}, (event, props) => {
    if (event === '$feature_flag_called' && props?.$feature_flag === 'pricing-decoupled-web-exp') {
      markerAtExposureCapture = storage.get('capgo_pricing_exp_exposed:modular_pricing')
    }
  })

  // Visit 1: /pricing/ with capgo-pricing-exp-variant=modular_pricing
  const stub1 = bootPosthogStub({ metas: { 'capgo-pricing-exp-variant': 'modular_pricing' }, storage })
  expect(storage.get('capgo_pricing_exp_exposed:modular_pricing')).toBeUndefined()
  replayStub(stub1, ph, 'loaded-first')
  expect(markerAtExposureCapture).toBeUndefined()
  expect(storage.get('capgo_pricing_exp_exposed:modular_pricing')).toBe('1')

  // Visit 1b: reload /pricing/ with the same sessionStorage, must NOT emit a duplicate $feature_flag_called
  const stub1b = bootPosthogStub({ metas: { 'capgo-pricing-exp-variant': 'modular_pricing' }, storage })
  replayStub(stub1b, ph, 'loaded-first')

  // Visit 2: /register/ (no pricing meta tag), must keep $feature/pricing-decoupled-web-exp for signup attribution
  const stub2 = bootPosthogStub({ storage })
  stub2.capture('user_signed_up', { signup_confirmation: 'client' })
  replayStub(stub2, ph, 'loaded-first')

  const expectedProps = {
    '$feature/pricing-decoupled-web-exp': 'modular_pricing',
    pricing_exp_variant: 'modular_pricing',
  }
  expect(events).toEqual([
    {
      event: '$feature_flag_called',
      ...expectedProps,
      $feature_flag: 'pricing-decoupled-web-exp',
      $feature_flag_response: 'modular_pricing',
    },
    { event: '$pageview', ...expectedProps },
    { event: '$pageview', ...expectedProps },
    { event: '$pageview', ...expectedProps },
    { event: 'user_signed_up', ...expectedProps, signup_confirmation: 'client' },
  ])
  expect(events.filter((e) => e.event === '$feature_flag_called')).toHaveLength(1)
})

test('retains pricing-decoupled-web-exp attribution on /register/ when the pricing page SDK never executes, and clears it when disabled', () => {
  const storage = new Map<string, string>()

  // Visit /pricing/ and navigate away before array.js loads (stub is never replayed).
  bootPosthogStub({ metas: { 'capgo-pricing-exp-variant': 'modular_pricing' }, storage })
  expect(storage.get('capgo_pricing_exp_variant')).toBe('modular_pricing')
  expect(storage.get('capgo_pricing_exp_exposed:modular_pricing')).toBeUndefined()

  // Land on /register/ with a brand-new PostHog client and no pricing meta tags.
  // Pending exposure from /pricing/ must be captured once before $pageview and queued signup.
  const registerClient = createMockPostHogClient()
  const registerStub = bootPosthogStub({ storage })
  registerStub.capture('user_signed_up', { signup_confirmation: 'client' })
  replayStub(registerStub, registerClient.ph, 'loaded-first')

  const expectedProps = {
    '$feature/pricing-decoupled-web-exp': 'modular_pricing',
    pricing_exp_variant: 'modular_pricing',
  }
  expect(registerClient.properties).toEqual(expectedProps)
  expect(storage.get('capgo_pricing_exp_exposed:modular_pricing')).toBe('1')
  expect(registerClient.events).toEqual([
    {
      event: '$feature_flag_called',
      ...expectedProps,
      $feature_flag: 'pricing-decoupled-web-exp',
      $feature_flag_response: 'modular_pricing',
    },
    { event: '$pageview', ...expectedProps },
    { event: 'user_signed_up', ...expectedProps, signup_confirmation: 'client' },
  ])

  // Subsequent downstream page in the same session must NOT emit a duplicate exposure.
  replayStub(bootPosthogStub({ storage }), registerClient.ph, 'loaded-first')
  expect(registerClient.events.filter((e) => e.event === '$feature_flag_called')).toHaveLength(1)

  // Explicit disabled status clears persisted variant, exposure dedup key, and PostHog super-properties.
  const disabledStub = bootPosthogStub({ metas: { 'capgo-pricing-exp-status': 'disabled' }, storage })
  replayStub(disabledStub, registerClient.ph, 'loaded-first')
  expect(storage.has('capgo_pricing_exp_variant')).toBe(false)
  expect(storage.has('capgo_pricing_exp_exposed:modular_pricing')).toBe(false)
  expect(registerClient.properties).toEqual({})

  // Subsequent downstream page with a fresh client stays clean.
  const afterDisabledClient = createMockPostHogClient()
  replayStub(bootPosthogStub({ storage }), afterDisabledClient.ph, 'loaded-first')
  expect(afterDisabledClient.properties).toEqual({})
  expect(afterDisabledClient.events).toEqual([{ event: '$pageview' }])
})

test('does not emit pricing-decoupled-web-exp exposure and clears stale super-properties and modular selection when status is disabled', () => {
  const storage = new Map<string, string>([
    ['capgo_pricing_exp_variant', 'modular_pricing'],
    ['capgo_pricing_exp_exposed:modular_pricing', '1'],
    ['capgo_modular_pricing_selection', '{"pricing_exp":"modular_pricing","scale":"growth","addons":["managed_byoc"]}'],
    ['capgo_modular_pricing_locale_switch', '{"targetPath":"/fr/register","createdAt":1700000000000}'],
    ['capgo_modular_pricing_register_path', '/fr/register'],
  ])
  const documentStub = { cookie: 'capgo_modular_pricing_selection=%7B%22scale%22%3A%22growth%22%7D' }
  const { ph, properties, events } = createMockPostHogClient({
    '$feature/pricing-decoupled-web-exp': 'modular_pricing',
    pricing_exp_variant: 'modular_pricing',
  })
  const stub = bootPosthogStub({
    metas: { 'capgo-pricing-exp-status': 'disabled', 'capgo-pricing-exp-variant': 'control' },
    storage,
    documentStub,
  })
  replayStub(stub, ph, 'loaded-first')
  expect(events).toEqual([{ event: '$pageview' }])
  expect(properties).toEqual({})
  expect(storage.has('capgo_pricing_exp_variant')).toBe(false)
  expect(storage.has('capgo_pricing_exp_exposed:modular_pricing')).toBe(false)
  expect(storage.has('capgo_modular_pricing_selection')).toBe(false)
  expect(storage.has('capgo_modular_pricing_locale_switch')).toBe(false)
  expect(storage.has('capgo_modular_pricing_register_path')).toBe(false)
  expect(documentStub.cookie).toBe('capgo_modular_pricing_selection=; path=/; max-age=0; samesite=lax; domain=.capgo.app; secure')
})

test('does not emit pricing-decoupled-web-exp exposure for QA query overrides on pricing or downstream pages', () => {
  const storage = new Map<string, string>()
  const pricingClient = createMockPostHogClient()
  const pricingStub = bootPosthogStub({
    metas: { 'capgo-pricing-exp-status': 'override', 'capgo-pricing-exp-variant': 'modular_pricing' },
    storage,
  })
  replayStub(pricingStub, pricingClient.ph, 'loaded-first')
  expect(pricingClient.events).toEqual([{ event: '$pageview' }])
  expect(pricingClient.properties).toEqual({})
  expect(storage.has('capgo_pricing_exp_variant')).toBe(false)

  // Navigating to /register/ after a QA override must stay clean as well.
  const registerClient = createMockPostHogClient()
  replayStub(bootPosthogStub({ storage }), registerClient.ph, 'loaded-first')
  expect(registerClient.events).toEqual([{ event: '$pageview' }])
  expect(registerClient.properties).toEqual({})
})

test('removes stale stored pricing variant when sessionStorage.setItem throws on a new Worker assignment', () => {
  const storage = new Map<string, string>([['capgo_pricing_exp_variant', 'control']])
  const pricingClient = createMockPostHogClient()
  replayStub(
    bootPosthogStub({ metas: { 'capgo-pricing-exp-variant': 'modular_pricing' }, storage, failSetItem: true }),
    pricingClient.ph,
    'loaded-first',
  )
  expect(pricingClient.properties).toEqual({
    '$feature/pricing-decoupled-web-exp': 'modular_pricing',
    pricing_exp_variant: 'modular_pricing',
  })
  expect(storage.has('capgo_pricing_exp_variant')).toBe(false)

  // Downstream page without pricing meta must not restore the stale 'control' variant.
  const downstreamClient = createMockPostHogClient()
  replayStub(bootPosthogStub({ storage }), downstreamClient.ph, 'loaded-first')
  expect(downstreamClient.properties).toEqual({})
  expect(downstreamClient.events).toEqual([{ event: '$pageview' }])
})

test('clears stale pricing super-properties on /register/ when no assignment exists in meta or sessionStorage', () => {
  for (const order of ['loaded-first', 'stub-first'] as const) {
    const storage = new Map<string, string>()
    const { ph, properties, events } = createMockPostHogClient({
      '$feature/unrelated': 'control',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    })
    const stub = bootPosthogStub({ storage })
    stub.capture('user_signed_up', { signup_confirmation: 'client' })
    replayStub(stub, ph, order)

    expect(properties).toEqual({ '$feature/unrelated': 'control' })
    expect(events.filter((e) => e.event === '$feature_flag_called')).toHaveLength(0)
    const expectedSignup = {
      event: 'user_signed_up',
      '$feature/unrelated': 'control',
      signup_confirmation: 'client',
    }
    const expectedPageview = {
      event: '$pageview',
      '$feature/unrelated': 'control',
    }
    expect(events).toEqual(order === 'loaded-first' ? [expectedPageview, expectedSignup] : [expectedSignup, expectedPageview])
  }
})

test('clears stale pricing super-properties on unrecognized variants, QA override, and unreadable sessionStorage', () => {
  const cases: Array<{ name: string; metas?: Record<string, string>; storage?: Map<string, string>; failGetItem?: boolean }> = [
    { name: 'unrecognized stored variant', storage: new Map([['capgo_pricing_exp_variant', 'unknown']]) },
    { name: 'unrecognized meta variant', metas: { 'capgo-pricing-exp-variant': 'unknown' }, storage: new Map([['capgo_pricing_exp_variant', 'modular_pricing']]) },
    { name: 'QA override', metas: { 'capgo-pricing-exp-status': 'override', 'capgo-pricing-exp-variant': 'modular_pricing' }, storage: new Map<string, string>() },
    { name: 'unreadable sessionStorage', storage: new Map([['capgo_pricing_exp_variant', 'modular_pricing']]), failGetItem: true },
  ]

  for (const testCase of cases) {
    const { ph, properties, events } = createMockPostHogClient({
      '$feature/unrelated': 'keep',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    })
    const stub = bootPosthogStub({
      metas: testCase.metas,
      storage: testCase.storage,
      failGetItem: testCase.failGetItem,
    })
    replayStub(stub, ph, 'loaded-first')
    expect(properties, testCase.name).toEqual({ '$feature/unrelated': 'keep' })
    expect(events, testCase.name).toEqual([{ event: '$pageview', '$feature/unrelated': 'keep' }])
  }
})

test('does not restore stored treatment or emit pending exposure when pricing response is marked unavailable', () => {
  for (const order of ['loaded-first', 'stub-first'] as const) {
    // Stored modular_pricing variant with NO exposed marker (pending exposure) plus existing super-properties.
    const storage = new Map<string, string>([['capgo_pricing_exp_variant', 'modular_pricing']])
    const { ph, properties, events } = createMockPostHogClient({
      '$feature/unrelated': 'keep',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    })
    const stub = bootPosthogStub({
      pathname: '/pricing/',
      metas: { 'capgo-pricing-exp-status': 'unavailable' },
      storage,
    })
    replayStub(stub, ph, order)

    expect(storage.has('capgo_pricing_exp_variant')).toBe(false)
    expect(storage.has('capgo_pricing_exp_exposed:modular_pricing')).toBe(false)
    expect(properties).toEqual({ '$feature/unrelated': 'keep' })
    expect(events).toEqual([{ event: '$pageview', '$feature/unrelated': 'keep' }])

    // Subsequent downstream /register/ visit stays clean and does not emit a pending exposure.
    const registerClient = createMockPostHogClient({ '$feature/unrelated': 'keep' })
    const registerStub = bootPosthogStub({ pathname: '/register/', storage })
    registerStub.capture('user_signed_up', { signup_confirmation: 'client' })
    replayStub(registerStub, registerClient.ph, order)
    expect(registerClient.properties).toEqual({ '$feature/unrelated': 'keep' })
    expect(registerClient.events.filter((e) => e.event === '$feature_flag_called')).toHaveLength(0)
  }
})

test('does not restore stored treatment or emit exposure on an unmarked pricing page such as a stale localized translation', () => {
  for (const pathname of ['/pricing/', '/pricing', '/fr/pricing/', '/de/pricing']) {
    const storage = new Map<string, string>([['capgo_pricing_exp_variant', 'modular_pricing']])
    const { ph, properties, events } = createMockPostHogClient({
      '$feature/unrelated': 'keep',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    })
    const stub = bootPosthogStub({ pathname, storage })
    replayStub(stub, ph, 'loaded-first')

    expect(storage.has('capgo_pricing_exp_variant'), pathname).toBe(false)
    expect(storage.has('capgo_pricing_exp_exposed:modular_pricing'), pathname).toBe(false)
    expect(properties, pathname).toEqual({ '$feature/unrelated': 'keep' })
    expect(events, pathname).toEqual([{ event: '$pageview', '$feature/unrelated': 'keep' }])
  }
})

test('downstream /register/ and localized /fr/register/ pages still restore stored treatment and recover pending exposure', () => {
  for (const pathname of ['/register/', '/fr/register/']) {
    const storage = new Map<string, string>([['capgo_pricing_exp_variant', 'modular_pricing']])
    const { ph, properties, events } = createMockPostHogClient()
    const stub = bootPosthogStub({ pathname, storage })
    stub.capture('user_signed_up', { signup_confirmation: 'client' })
    replayStub(stub, ph, 'loaded-first')

    const expectedProps = {
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    }
    expect(properties, pathname).toEqual(expectedProps)
    expect(storage.get('capgo_pricing_exp_exposed:modular_pricing'), pathname).toBe('1')
    expect(events, pathname).toEqual([
      {
        event: '$feature_flag_called',
        ...expectedProps,
        $feature_flag: 'pricing-decoupled-web-exp',
        $feature_flag_response: 'modular_pricing',
      },
      { event: '$pageview', ...expectedProps },
      { event: 'user_signed_up', ...expectedProps, signup_confirmation: 'client' },
    ])
  }
})
