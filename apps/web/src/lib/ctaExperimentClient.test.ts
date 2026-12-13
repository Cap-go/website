import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { EXP_EXPOSED_STORAGE_KEY } from './conversionExperiments'
import { clearCtaExposure, extractVisibleCtaText, initCtaExperimentClient } from './ctaExperimentClient'

function createStorageMock(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    dump: () => Object.fromEntries(map.entries()),
  }
}

describe('ctaExperimentClient', () => {
  test('extractVisibleCtaText excludes hidden paid-offer copy', () => {
    const fakeButton = {
      textContent: 'Try free — No credit cardStart shipping now',
      querySelector: (selector: string) => {
        if (selector === '[data-cta-exp-slot]') return { textContent: '  Try free — No credit card  ' }
        return null
      },
    } as unknown as HTMLElement
    expect(extractVisibleCtaText(fakeButton)).toBe('Try free — No credit card')
  })

  test('initCtaExperimentClient clears stale CTA exposure when visitor enters a paid offer', () => {
    const storage = createStorageMock({
      [EXP_EXPOSED_STORAGE_KEY]: JSON.stringify({ r1: 'T', cta: 'r1:v03' }),
    })
    const prevWindow = (globalThis as { window?: unknown }).window
    const prevDocument = (globalThis as { document?: unknown }).document
    ;(globalThis as { window?: unknown }).window = { localStorage: storage, location: { search: '', pathname: '/register/' } }
    ;(globalThis as { document?: unknown }).document = {
      documentElement: { dataset: { offer: 'direct' } },
      querySelector: () => null,
      addEventListener: () => {},
    }
    try {
      initCtaExperimentClient(false)
      expect(JSON.parse(storage.getItem(EXP_EXPOSED_STORAGE_KEY)!)).toEqual({ r1: 'T' })
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
      ;(globalThis as { document?: unknown }).document = prevDocument
    }
  })

  test('initCtaExperimentClient ignores ?cta_override in production when Worker meta tags are absent', () => {
    const storage = createStorageMock({
      [EXP_EXPOSED_STORAGE_KEY]: JSON.stringify({ cta: 'r1:v03' }),
    })
    const prevWindow = (globalThis as { window?: unknown }).window
    const prevDocument = (globalThis as { document?: unknown }).document
    ;(globalThis as { window?: unknown }).window = {
      localStorage: storage,
      location: { search: '?cta_override=v03', pathname: '/' },
    }
    ;(globalThis as { document?: unknown }).document = {
      documentElement: { dataset: {} },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
    }
    try {
      initCtaExperimentClient(false)
      expect(storage.getItem(EXP_EXPOSED_STORAGE_KEY)).toBeNull()
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
      ;(globalThis as { document?: unknown }).document = prevDocument
    }
  })

  test('initCtaExperimentClient preserves prior CTA exposure during transient Worker config outage', () => {
    const storage = createStorageMock({
      [EXP_EXPOSED_STORAGE_KEY]: JSON.stringify({ cta: 'r1:v03' }),
    })
    const prevWindow = (globalThis as { window?: unknown }).window
    const prevDocument = (globalThis as { document?: unknown }).document
    ;(globalThis as { window?: unknown }).window = {
      localStorage: storage,
      location: { search: '', pathname: '/register/' },
    }
    ;(globalThis as { document?: unknown }).document = {
      documentElement: { dataset: {} },
      querySelector: (selector: string) => (selector === 'meta[name="capgo-cta-status"]' ? { getAttribute: () => 'unavailable' } : null),
      querySelectorAll: () => [],
      addEventListener: () => {},
    }
    try {
      initCtaExperimentClient(false)
      expect(JSON.parse(storage.getItem(EXP_EXPOSED_STORAGE_KEY)!)).toEqual({ cta: 'r1:v03' })
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
      ;(globalThis as { document?: unknown }).document = prevDocument
    }
  })

  test('initCtaExperimentClient persists Worker meta variant and tracks clean cta_experiment_click payload', () => {
    const storage = createStorageMock()
    const captured: Array<{ event: string; props: Record<string, unknown> }> = []
    let clickHandler: ((event: unknown) => void) | undefined

    const prevWindow = (globalThis as { window?: unknown }).window
    const prevDocument = (globalThis as { document?: unknown }).document
    ;(globalThis as { window?: unknown }).window = {
      localStorage: storage,
      location: { search: '', pathname: '/' },
      posthog: {
        capture: (event: string, props: Record<string, unknown>) => captured.push({ event, props }),
      },
    }
    ;(globalThis as { document?: unknown }).document = {
      documentElement: { dataset: {} },
      querySelector: (selector: string) => {
        if (selector === 'meta[name="capgo-cta-round"]') return { getAttribute: () => 'r1' }
        if (selector === 'meta[name="capgo-cta-variant"]') return { getAttribute: () => 'v06' }
        return null
      },
      addEventListener: (name: string, fn: (event: unknown) => void) => {
        if (name === 'click') clickHandler = fn
      },
    }

    try {
      initCtaExperimentClient(false)
      expect(JSON.parse(storage.getItem(EXP_EXPOSED_STORAGE_KEY)!)).toEqual({ cta: 'r1:v06' })

      const fakeButton = {
        id: 'hero-signup-cta',
        dataset: { ctaExpButton: 'signup' },
        textContent: 'Build & update apps freeStart shipping now',
        querySelector: (selector: string) => (selector === '[data-cta-exp-slot]' ? { textContent: 'Build & update apps free' } : null),
      }
      clickHandler?.({ target: { closest: () => fakeButton } })

      expect(captured).toEqual([
        {
          event: 'cta_experiment_click',
          props: {
            $feature_flag: 'cta_reg_experiment',
            cta_exp_round: 'r1',
            cta_exp_variant: 'v06',
            cta_slot: 'signup',
            cta_id: 'hero-signup-cta',
            cta_text: 'Build & update apps free',
            page_path: '/',
          },
        },
      ])

      clearCtaExposure()
      expect(storage.getItem(EXP_EXPOSED_STORAGE_KEY)).toBeNull()
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWindow
      ;(globalThis as { document?: unknown }).document = prevDocument
    }
  })

  test('Layout.astro inline script restores default labels only when capgo-cta-variant meta is present (preserving localized pages)', () => {
    const layout = readFileSync(new URL('../layouts/Layout.astro', import.meta.url), 'utf8')
    const match = layout.match(/<script is:inline>([\s\S]*?data-cta-exp-default[\s\S]*?)<\/script>/)
    expect(match).not.toBeNull()

    const submitLabel = {
      textContent: 'Start 14-day free trial',
      getAttribute: (name: string) => (name === 'data-cta-exp-default' ? 'Create free account' : null),
    }
    const styledButton = {
      removed: [] as string[],
      removeAttribute(name: string) {
        this.removed.push(name)
      },
    }
    runInNewContext(match![1], {
      document: {
        documentElement: { hasAttribute: (name: string) => name === 'data-offer' },
        querySelector: (selector: string) => (selector === 'meta[name="capgo-cta-variant"]' ? { content: 'v03' } : null),
        querySelectorAll: (selector: string) => {
          if (selector === '[data-cta-exp-default]') return [submitLabel]
          if (selector === '[data-cta-exp-style]') return [styledButton]
          return []
        },
      },
    })

    expect(submitLabel.textContent).toBe('Create free account')
    expect(styledButton.removed).toEqual(['data-cta-exp-style'])

    // Localized page (/fr/register/?offer=trial_card) has no capgo-cta-variant meta -> translated label stays untouched.
    const frenchSubmitLabel = {
      textContent: 'Créer un compte gratuit',
      getAttribute: (name: string) => (name === 'data-cta-exp-default' ? 'Create free account' : null),
    }
    runInNewContext(match![1], {
      document: {
        documentElement: { hasAttribute: (name: string) => name === 'data-offer' },
        querySelector: () => null,
        querySelectorAll: (selector: string) => (selector === '[data-cta-exp-default]' ? [frenchSubmitLabel] : []),
      },
    })
    expect(frenchSubmitLabel.textContent).toBe('Créer un compte gratuit')
  })

  test('Attribution.astro inline script persists capgo_cta_excl=1 on localized ?offer=trial_card landings', () => {
    const attribution = readFileSync(new URL('../components/Attribution.astro', import.meta.url), 'utf8')
    const match = attribution.match(/<script[\s\S]*?is:inline[\s\S]*?>([\s\S]*?)<\/script>/)
    expect(match).not.toBeNull()

    const cookies: string[] = []
    const doc = {
      documentElement: { setAttribute() {} },
      get cookie() {
        return cookies.join('; ')
      },
      set cookie(val: string) {
        cookies.push(val)
      },
    }
    runInNewContext(match![1], {
      cookieName: 'capgo_attribution',
      storageKey: 'capgo_attribution',
      maxAge: 15552000,
      offerParam: 'offer',
      directOffer: 'trial_card',
      legacyDirectOffer: 'direct',
      document: doc,
      localStorage: createStorageMock(),
      location: { pathname: '/fr/', search: '?offer=trial_card', hostname: 'capgo.app', protocol: 'https:' },
      URLSearchParams,
      Date,
      JSON,
      RegExp,
      isFinite,
      encodeURIComponent,
      decodeURIComponent,
    })

    expect(cookies.some((c) => c.startsWith('capgo_cta_excl=1; path=/; max-age=2592000; samesite=lax; secure'))).toBe(true)
  })
})
