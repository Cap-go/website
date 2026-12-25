import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const posthogScript = () =>
  readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8')
    .split('<script is:inline>')[1]
    .split('</script>')[0]

test('returning visitors lose the retired registration labels before queued signups and the first pageview', () => {
  type Stub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
    capture: (event: string, props?: Record<string, unknown>) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const window = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window,
    document: { cookie: '', querySelector: () => null },
    get posthog() {
      return window.posthog
    },
  })
  const stub = window.posthog
  stub.capture('user_signed_up')
  const active = '$feature/unrelated'
  const properties: Record<string, unknown> = {
    [active]: 'control',
    '$feature/reg_tools_cloud_build_cta': 'treatment',
    '$feature/reg_password_instant_assist': 'treatment',
    '$feature/cta_reg_experiment': 'v01',
    cta_exp_round: 'r1',
    cta_exp_variant: 'v01',
  }
  const events: unknown[] = []
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      events.push({ event, ...properties, ...props })
    },
  }
  for (const [method, ...args] of stub) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }
  stub._i[0][1].loaded(ph)
  expect(events).toEqual([
    { event: 'user_signed_up', [active]: 'control' },
    { event: '$pageview', [active]: 'control' },
  ])
})

test('captures CTA exposure in loaded before stub replay and commits dedup only after capture', () => {
  type Stub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
    capture: (event: string, props?: Record<string, unknown>) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const window = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  const metas: Record<string, string> = {
    'capgo-cta-round': 'r1',
    'capgo-cta-variant': 'v03',
  }
  const storage = new Map<string, string>()
  runInNewContext(posthogScript(), {
    window,
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    document: {
      cookie: '',
      documentElement: { hasAttribute: () => false },
      querySelector: (selector: string) => {
        const match = selector.match(/^meta\[name="(.+)"\]$/)
        return match && metas[match[1]] ? { content: metas[match[1]] } : null
      },
    },
    get posthog() {
      return window.posthog
    },
  })
  // Simulate a fast signup queued on the stub before array.js finishes loading.
  window.posthog.capture('user_signed_up', { signup_confirmation: 'client' })
  // Session deduplication must NOT be committed while array.js has not loaded yet.
  expect(storage.get('capgo_cta_exposed:r1:v03')).toBeUndefined()

  const properties: Record<string, unknown> = {}
  const events: Array<Record<string, unknown>> = []
  let markerAtExposureCapture: string | undefined = 'not-called'
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      if (event === '$feature_flag_called') {
        markerAtExposureCapture = storage.get('capgo_cta_exposed:r1:v03')
      }
      events.push({ event, ...properties, ...props })
    },
  }
  // Model posthog-js@1.458.10 bootstrap order: config.loaded(ph) runs BEFORE _execute_array(stub).
  window.posthog._i[0][1].loaded(ph)
  expect(markerAtExposureCapture).toBeUndefined()
  expect(storage.get('capgo_cta_exposed:r1:v03')).toBe('1')
  for (const [method, ...args] of window.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }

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
  type Stub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
    capture: (event: string, props?: Record<string, unknown>) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const window = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window,
    document: {
      cookie: '',
      documentElement: { hasAttribute: () => false },
      querySelector: (selector: string) => (selector === 'meta[name="capgo-cta-status"]' ? { content: 'unavailable' } : null),
    },
    get posthog() {
      return window.posthog
    },
  })
  window.posthog.capture('user_signed_up', { signup_confirmation: 'client' })
  const properties: Record<string, unknown> = {
    '$feature/cta_reg_experiment': 'v03',
    cta_exp_round: 'r1',
    cta_exp_variant: 'v03',
  }
  const events: Array<Record<string, unknown>> = []
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      events.push({ event, ...properties, ...props })
    },
  }
  window.posthog._i[0][1].loaded(ph)
  for (const [method, ...args] of window.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }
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
  type Stub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
    capture: (event: string, props?: Record<string, unknown>) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const storage = new Map<string, string>()
  const properties: Record<string, unknown> = {}
  const events: Array<Record<string, unknown>> = []
  let markerAtExposureCapture: string | undefined = 'not-called'
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      if (event === '$feature_flag_called' && props?.$feature_flag === 'pricing-decoupled-web-exp') {
        markerAtExposureCapture = storage.get('capgo_pricing_exp_exposed:modular_pricing')
      }
      events.push({ event, ...properties, ...props })
    },
  }

  // Visit 1: /pricing/ with capgo-pricing-exp-variant=modular_pricing
  const window1 = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window: window1,
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    document: {
      cookie: '',
      documentElement: { hasAttribute: () => false },
      querySelector: (selector: string) => (selector === 'meta[name="capgo-pricing-exp-variant"]' ? { content: 'modular_pricing' } : null),
    },
    get posthog() {
      return window1.posthog
    },
  })
  expect(storage.get('capgo_pricing_exp_exposed:modular_pricing')).toBeUndefined()
  window1.posthog._i[0][1].loaded(ph)
  expect(markerAtExposureCapture).toBeUndefined()
  expect(storage.get('capgo_pricing_exp_exposed:modular_pricing')).toBe('1')
  for (const [method, ...args] of window1.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }

  // Visit 1b: reload /pricing/ with the same sessionStorage — must NOT emit a duplicate $feature_flag_called
  const window1b = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window: window1b,
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    document: {
      cookie: '',
      documentElement: { hasAttribute: () => false },
      querySelector: (selector: string) => (selector === 'meta[name="capgo-pricing-exp-variant"]' ? { content: 'modular_pricing' } : null),
    },
    get posthog() {
      return window1b.posthog
    },
  })
  window1b.posthog._i[0][1].loaded(ph)
  for (const [method, ...args] of window1b.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }

  // Visit 2: /register/ (no pricing meta tag) — must keep $feature/pricing-decoupled-web-exp for signup attribution
  const window2 = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window: window2,
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    document: {
      cookie: '',
      documentElement: { hasAttribute: () => false },
      querySelector: () => null,
    },
    get posthog() {
      return window2.posthog
    },
  })
  window2.posthog.capture('user_signed_up', { signup_confirmation: 'client' })
  window2.posthog._i[0][1].loaded(ph)
  for (const [method, ...args] of window2.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }

  expect(events).toEqual([
    {
      event: '$feature_flag_called',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
      $feature_flag: 'pricing-decoupled-web-exp',
      $feature_flag_response: 'modular_pricing',
    },
    {
      event: '$pageview',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    },
    {
      event: '$pageview',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    },
    {
      event: '$pageview',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
    },
    {
      event: 'user_signed_up',
      '$feature/pricing-decoupled-web-exp': 'modular_pricing',
      pricing_exp_variant: 'modular_pricing',
      signup_confirmation: 'client',
    },
  ])
  expect(events.filter((e) => e.event === '$feature_flag_called')).toHaveLength(1)
})

test('does not emit pricing-decoupled-web-exp exposure and clears stale super-properties when status is disabled', () => {
  type Stub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
    capture: (event: string, props?: Record<string, unknown>) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const metas: Record<string, string> = {
    'capgo-pricing-exp-status': 'disabled',
    'capgo-pricing-exp-variant': 'control',
  }
  const properties: Record<string, unknown> = {
    '$feature/pricing-decoupled-web-exp': 'modular_pricing',
    pricing_exp_variant: 'modular_pricing',
  }
  const events: Array<Record<string, unknown>> = []
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      events.push({ event, ...properties, ...props })
    },
  }
  const windowStub = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window: windowStub,
    document: {
      cookie: '',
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
  windowStub.posthog._i[0][1].loaded(ph)
  for (const [method, ...args] of windowStub.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }
  expect(events).toEqual([{ event: '$pageview' }])
  expect(properties).toEqual({})
})

test('does not emit pricing-decoupled-web-exp exposure for QA query overrides', () => {
  type Stub = Array<['unregister' | 'register' | 'capture', ...unknown[]]> & {
    capture: (event: string, props?: Record<string, unknown>) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const metas: Record<string, string> = {
    'capgo-pricing-exp-status': 'override',
    'capgo-pricing-exp-variant': 'modular_pricing',
  }
  const properties: Record<string, unknown> = {}
  const events: Array<Record<string, unknown>> = []
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    register(props: Record<string, unknown>) {
      Object.assign(properties, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      events.push({ event, ...properties, ...props })
    },
  }
  const windowStub = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(posthogScript(), {
    window: windowStub,
    document: {
      cookie: '',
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
  windowStub.posthog._i[0][1].loaded(ph)
  for (const [method, ...args] of windowStub.posthog) {
    ;(ph[method] as (...a: unknown[]) => void)(...args)
  }
  expect(events).toEqual([{ event: '$pageview' }])
  expect(properties).toEqual({})
})
