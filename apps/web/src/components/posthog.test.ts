import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('returning visitors lose the retired password label before queued signups and the first pageview', () => {
  const script = readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8')
    .split('<script is:inline>')[1]
    .split('</script>')[0]
  type Stub = Array<['unregister' | 'capture', string]> & {
    capture: (event: string) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const window = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(script, {
    window,
    document: { cookie: '', querySelector: () => null },
    get posthog() {
      return window.posthog
    },
  })
  const stub = window.posthog
  stub.capture('user_signed_up')
  const active = '$feature/reg_tools_cloud_build_cta'
  const properties: Record<string, string> = { [active]: 'control', '$feature/reg_password_instant_assist': 'treatment' }
  const events: unknown[] = []
  const ph = {
    unregister(key: string) {
      delete properties[key]
    },
    capture(event: string) {
      events.push({ event, ...properties })
    },
  }
  for (const [method, key] of stub) ph[method](key)
  stub._i[0][1].loaded(ph)
  expect(events).toEqual([
    { event: 'user_signed_up', [active]: 'control' },
    { event: '$pageview', [active]: 'control' },
  ])
})

test('registers CTA experiment super properties and captures $feature_flag_called from Worker meta tags', () => {
  const script = readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8')
    .split('<script is:inline>')[1]
    .split('</script>')[0]
  type Stub = Array<['unregister' | 'capture', string]> & {
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const window = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  const metas: Record<string, string> = {
    'capgo-cta-round': 'r1',
    'capgo-cta-variant': 'v03',
  }
  const storage = new Map<string, string>()
  runInNewContext(script, {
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
  const registered: Record<string, unknown> = {}
  const events: Array<{ event: string; props?: Record<string, unknown> }> = []
  const ph = {
    unregister() {},
    register(props: Record<string, unknown>) {
      Object.assign(registered, props)
    },
    capture(event: string, props?: Record<string, unknown>) {
      events.push({ event, props })
    },
  }
  window.posthog._i[0][1].loaded(ph)
  expect(registered).toEqual({
    '$feature/cta_reg_experiment': 'v03',
    cta_exp_round: 'r1',
    cta_exp_variant: 'v03',
  })
  expect(events).toEqual([
    {
      event: '$feature_flag_called',
      props: { $feature_flag: 'cta_reg_experiment', $feature_flag_response: 'v03', cta_exp_round: 'r1' },
    },
    { event: '$pageview', props: undefined },
  ])
})
