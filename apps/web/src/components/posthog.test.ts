import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('returning visitors lose the retired password label before queued signups and the first pageview', () => {
  const script = readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8').split('<script is:inline>')[1].split('</script>')[0]
  type Stub = Array<['unregister' | 'capture', string]> & {
    capture: (event: string) => void
    _i: [string, { loaded: (client: typeof ph) => void }][]
  }
  const window = { capgoThirdParty: { load() {} }, posthog: [] as unknown as Stub }
  runInNewContext(script, { window, document: { cookie: '', querySelector: () => null }, get posthog() { return window.posthog } })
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
