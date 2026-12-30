import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import {
  addonDisplayMonthlyPrice,
  buildConsoleRedirectTarget,
  buildModularAnalyticsPayload,
  buildModularRegisterUrl,
  calculateModularPricing,
  captureModularPricingSelectionFromSearch,
  clearModularPricingLocaleSwitch,
  clearModularPricingSelection,
  consumeModularPricingLocaleSwitch,
  decorateConsoleLoginUrl,
  deserializeModularPricingSelection,
  ENTERPRISE_ALL_IN_BUNDLE,
  getCurrentNavigationType,
  hasDemoRecommendedAddon,
  isModularAddonId,
  isNonBuilderRegisterHref,
  isUsageScaleId,
  markModularPricingLocaleSwitch,
  MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY,
  MODULAR_ADDONS,
  MODULAR_LOCALE_SWITCH_STORAGE_KEY,
  MODULAR_LOCALE_SWITCH_TTL_MS,
  MODULAR_SELECTION_COOKIE_NAME,
  MODULAR_SELECTION_STORAGE_KEY,
  MODULAR_SELECTION_TTL_MS,
  MODULAR_USAGE_SCALES,
  parseModularPricingSelection,
  parsePricingExpOverride,
  persistModularPricingSelection,
  readStoredModularPricingSelection,
  resolveModularLocaleSwitchTargetPath,
  resolveModularRegisterBasePath,
  sanitizeModularPricingSelection,
  scaleDisplayMonthlyPrice,
  SECURITY_DELIVERY_BUNDLE,
  toModularSelectionEventProps,
} from './modularPricing'

describe('modularPricing catalog & calculator', () => {
  test('matches Capgo usage tier prices and yearly 2-months-free discounts', () => {
    expect(MODULAR_USAGE_SCALES.map((s) => [s.id, s.monthlyPrice, s.yearlyPrice])).toEqual([
      ['payg', 0, 0],
      ['starter', 14, 140],
      ['growth', 39, 396],
      ['scale', 99, 998],
      ['hyper', 249, 2490],
    ])
    expect(MODULAR_ADDONS).toHaveLength(8)
    expect(MODULAR_ADDONS.map((a) => [a.id, a.monthlyPrice])).toEqual([
      ['custom_domain', 19],
      ['device_channels', 19],
      ['serving_regions', 29],
      ['build_speed', 29],
      ['sso_rbac_audit', 99],
      ['compliance_legal', 99],
      ['managed_byoc', 149],
      ['sla_slack_selfhost', 249],
    ])
  })

  test('computes a-la-carte total without triggering bundles when cheaper', () => {
    const monthly = calculateModularPricing('starter', ['custom_domain', 'serving_regions'], 'monthly')
    expect(monthly.activeBundle).toBeNull()
    expect(monthly.addonsAlaCarteMonthlyUsd).toBe(48)
    expect(monthly.addonsEffectiveMonthlyUsd).toBe(48)
    expect(monthly.bundleSavingsMonthlyUsd).toBe(0)
    expect(monthly.totalMonthlyUsd).toBe(62)
    expect(monthly.displayTotalPerMonthUsd).toBe(62)
    expect(monthly.demoRecommended).toBe(false)

    // Yearly billing applies 2 months free (10x monthly) on add-ons + exact plan yearly price
    const yearly = calculateModularPricing('starter', ['custom_domain', 'serving_regions'], 'yearly')
    expect(yearly.scaleAnnualUsd).toBe(140)
    expect(yearly.addonsEffectiveAnnualUsd).toBe(480)
    expect(yearly.totalAnnualUsd).toBe(620)
    expect(yearly.displayTotalPerMonthUsd).toBe(52)
  })

  test('auto-applies Security & Delivery Bundle (+$149/mo) whenever Security & Delivery a-la-carte exceeds $149', () => {
    // SSO ($99) + Compliance ($99) = $198 > $149 -> saves $49/mo and unlocks all 5 Security & Delivery modules
    const res = calculateModularPricing('starter', ['sso_rbac_audit', 'compliance_legal'], 'monthly')
    expect(res.activeBundle?.id).toBe(SECURITY_DELIVERY_BUNDLE.id)
    expect(res.addonsAlaCarteMonthlyUsd).toBe(198)
    expect(res.addonsEffectiveMonthlyUsd).toBe(149)
    expect(res.bundleSavingsMonthlyUsd).toBe(49)
    expect(res.totalMonthlyUsd).toBe(163)
    expect(res.standaloneAddons).toEqual([])
    expect(res.bonusIncludedAddons.map((a) => a.id)).toEqual(['custom_domain', 'device_channels', 'serving_regions'])
    expect(res.demoRecommended).toBe(true)

    // Security & Delivery Bundle ($149) + Build Speed ($29 standalone) = $178/mo ($1,780/yr)
    const withBuildSpeed = calculateModularPricing('payg', ['sso_rbac_audit', 'compliance_legal', 'build_speed'], 'yearly')
    expect(withBuildSpeed.activeBundle?.id).toBe(SECURITY_DELIVERY_BUNDLE.id)
    expect(withBuildSpeed.addonsAlaCarteMonthlyUsd).toBe(227)
    expect(withBuildSpeed.addonsEffectiveMonthlyUsd).toBe(178)
    expect(withBuildSpeed.addonsEffectiveAnnualUsd).toBe(1780)
    expect(withBuildSpeed.bundleSavingsMonthlyUsd).toBe(49)
    expect(withBuildSpeed.standaloneAddons.map((a) => a.id)).toEqual(['build_speed'])
    expect(withBuildSpeed.bonusIncludedAddons.map((a) => a.id)).toEqual(['custom_domain', 'device_channels', 'serving_regions'])

    // Security & Delivery Bundle ($149) + Managed BYOC ($149) = $298 (< $399 Enterprise All-In)
    const withByoc = calculateModularPricing('growth', ['sso_rbac_audit', 'compliance_legal', 'managed_byoc'], 'monthly')
    expect(withByoc.activeBundle?.id).toBe(SECURITY_DELIVERY_BUNDLE.id)
    expect(withByoc.addonsAlaCarteMonthlyUsd).toBe(347)
    expect(withByoc.addonsEffectiveMonthlyUsd).toBe(298)
    expect(withByoc.bundleSavingsMonthlyUsd).toBe(49)
    expect(withByoc.standaloneAddons.map((a) => a.id)).toEqual(['managed_byoc'])
    expect(withByoc.totalMonthlyUsd).toBe(337)
  })

  test('auto-applies Enterprise All-In Bundle (+$399/mo) whenever it beats a-la-carte and Security & Delivery Bundle', () => {
    // Managed BYOC ($149) + SLA ($249) = $398 (< $399 -> stays a-la-carte)
    const justBelow = calculateModularPricing('scale', ['managed_byoc', 'sla_slack_selfhost'], 'monthly')
    expect(justBelow.activeBundle).toBeNull()
    expect(justBelow.addonsEffectiveMonthlyUsd).toBe(398)
    expect(justBelow.bundleSavingsMonthlyUsd).toBe(0)

    // Adding Custom Domain ($19) pushes a-la-carte to $417 -> Enterprise All-In ($399) saves $18/mo and includes all 8 modules
    const crossed = calculateModularPricing('scale', ['managed_byoc', 'sla_slack_selfhost', 'custom_domain'], 'monthly')
    expect(crossed.activeBundle?.id).toBe(ENTERPRISE_ALL_IN_BUNDLE.id)
    expect(crossed.addonsAlaCarteMonthlyUsd).toBe(417)
    expect(crossed.addonsEffectiveMonthlyUsd).toBe(399)
    expect(crossed.bundleSavingsMonthlyUsd).toBe(18)
    expect(crossed.totalMonthlyUsd).toBe(498)
    expect(crossed.standaloneAddons).toEqual([])
    expect(crossed.bonusIncludedAddons).toHaveLength(5)

    // All 8 modules selected ($692 a-la-carte -> $399 Enterprise All-In, saving $293/mo)
    const allEight = calculateModularPricing(
      'hyper',
      MODULAR_ADDONS.map((a) => a.id),
      'yearly',
    )
    expect(allEight.activeBundle?.id).toBe(ENTERPRISE_ALL_IN_BUNDLE.id)
    expect(allEight.addonsAlaCarteMonthlyUsd).toBe(692)
    expect(allEight.addonsEffectiveMonthlyUsd).toBe(399)
    expect(allEight.bundleSavingsMonthlyUsd).toBe(293)
    expect(allEight.totalAnnualUsd).toBe(2490 + 3990)
    expect(allEight.displayTotalPerMonthUsd).toBe(Math.round((2490 + 3990) / 12))
    expect(allEight.bonusIncludedAddons).toEqual([])
  })

  test('detects demo-recommended enterprise modules accurately', () => {
    expect(hasDemoRecommendedAddon([])).toBe(false)
    expect(hasDemoRecommendedAddon(['custom_domain', 'device_channels', 'serving_regions', 'build_speed', 'sso_rbac_audit'])).toBe(false)
    expect(hasDemoRecommendedAddon(['compliance_legal'])).toBe(true)
    expect(hasDemoRecommendedAddon(['managed_byoc'])).toBe(true)
    expect(hasDemoRecommendedAddon(['sla_slack_selfhost'])).toBe(true)
  })

  test('builds register URLs with canonical sorted addons, optional interval, and preserves locale paths', () => {
    expect(buildModularRegisterUrl('/register/', 'starter', [])).toBe('/register/?pricing_exp=modular_pricing&scale=starter')
    expect(buildModularRegisterUrl('/register/', 'starter', [], 'yearly')).toBe('/register/?pricing_exp=modular_pricing&scale=starter&interval=yearly')
    expect(buildModularRegisterUrl('/register/', 'growth', ['sso_rbac_audit', 'custom_domain', 'custom_domain'], 'monthly')).toBe(
      '/register/?pricing_exp=modular_pricing&scale=growth&addons=custom_domain%2Csso_rbac_audit&interval=monthly',
    )
    expect(buildModularRegisterUrl('/fr/register/', 'payg', ['managed_byoc'])).toBe(
      '/fr/register/?pricing_exp=modular_pricing&scale=payg&addons=managed_byoc',
    )
  })

  test('derives localized register base path from the initial CTA href and preserves locale when rebuilding URLs', () => {
    const localizedBase = resolveModularRegisterBasePath('/fr/register/?pricing_exp=modular_pricing&scale=2k', 'https://capgo.app')
    expect(localizedBase).toBe('/fr/register/')
    expect(buildModularRegisterUrl(localizedBase, 'growth', ['sso_rbac_audit', 'custom_domain'], 'monthly')).toBe(
      '/fr/register/?pricing_exp=modular_pricing&scale=growth&addons=custom_domain%2Csso_rbac_audit&interval=monthly',
    )

    expect(resolveModularRegisterBasePath('https://capgo.app/es/register/?pricing_exp=modular_pricing&scale=starter', 'https://capgo.app')).toBe('/es/register/')
    expect(resolveModularRegisterBasePath('/register/?pricing_exp=modular_pricing&scale=starter', 'http://localhost:4321')).toBe('/register/')
    expect(resolveModularRegisterBasePath('', 'https://capgo.app')).toBe('/register/')
    expect(resolveModularRegisterBasePath(null, 'https://capgo.app')).toBe('/register/')
    expect(resolveModularRegisterBasePath('https://evil.example/register/', 'https://capgo.app')).toBe('/register/')
    expect(resolveModularRegisterBasePath('javascript:alert(1)', 'https://capgo.app')).toBe('/register/')

    // Guard against reintroducing unlocalized data-register-base overrides in ModularAddonsBuilder.astro.
    const builderSource = readFileSync(new URL('../components/pricing/ModularAddonsBuilder.astro', import.meta.url), 'utf8')
    expect(builderSource).not.toContain('data-register-base')
    expect(builderSource).toContain("resolveModularRegisterBasePath(primaryCtaEl?.getAttribute('href'), window.location.origin)")
  })

  test('parses and sanitizes modular pricing query selections strictly', () => {
    expect(parseModularPricingSelection('')).toBeNull()
    expect(parseModularPricingSelection('?pricing_exp=evil&scale=hacked&addons=unknown&interval=weekly')).toBeNull()

    expect(
      parseModularPricingSelection('?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit,invalid_addon,custom_domain,custom_domain&interval=yearly'),
    ).toEqual({
      pricing_exp: 'modular_pricing',
      scale: 'growth',
      addons: ['custom_domain', 'sso_rbac_audit'],
      interval: 'yearly',
    })

    expect(sanitizeModularPricingSelection({ pricing_exp: 'modular_pricing', scale: 'scale', addons: ['managed_byoc', 'bogus'], interval: 'monthly' })).toEqual({
      pricing_exp: 'modular_pricing',
      scale: 'scale',
      addons: ['managed_byoc'],
      interval: 'monthly',
    })
  })

  test('persists modular selection in sessionStorage and cookie and restores across reloads or OAuth flows', () => {
    const store = new Map<string, string>()
    const sessionStorageStub = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    }
    let cookieJar = ''
    const documentStub = {
      referrer: 'https://capgo.app/register/',
      get cookie() {
        return cookieJar
      },
      set cookie(value: string) {
        cookieJar = value
      },
    }
    const env = {
      sessionStorage: sessionStorageStub,
      document: documentStub,
      location: { hostname: 'capgo.app', protocol: 'https:', search: '' },
    }

    const captured = captureModularPricingSelectionFromSearch(
      '?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit,custom_domain,bad_key&interval=yearly',
      env,
    )
    expect(captured).toEqual({
      pricing_exp: 'modular_pricing',
      scale: 'growth',
      addons: ['custom_domain', 'sso_rbac_audit'],
      interval: 'yearly',
    })
    expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(true)
    expect(cookieJar).toContain(`${MODULAR_SELECTION_COOKIE_NAME}=`)
    expect(cookieJar).toContain('domain=.capgo.app')
    expect(cookieJar).toContain('; secure')

    // Locale switch without query params restores from sessionStorage
    expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)

    // OAuth redirect / new tab without sessionStorage falls back to cookie
    const cookieOnlyEnv = {
      sessionStorage: { getItem: () => null, setItem: () => {} },
      document: { cookie: cookieJar.split(';')[0] },
      location: { hostname: 'capgo.app', protocol: 'https:', search: '' },
    }
    expect(readStoredModularPricingSelection(cookieOnlyEnv)).toEqual(captured)

    // Explicit persist + corrupted deserialize safety
    persistModularPricingSelection({ pricing_exp: 'modular_pricing', scale: 'hyper', addons: ['sla_slack_selfhost'], interval: 'monthly' }, env)
    expect(readStoredModularPricingSelection(env)).toEqual({
      pricing_exp: 'modular_pricing',
      scale: 'hyper',
      addons: ['sla_slack_selfhost'],
      interval: 'monthly',
    })
    expect(deserializeModularPricingSelection('{not-json')).toBeNull()

    // Clearing removes both sessionStorage and expires the cookie with matching attributes
    clearModularPricingSelection(env)
    expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)
    expect(cookieJar).toBe(`${MODULAR_SELECTION_COOKIE_NAME}=; path=/; max-age=0; samesite=lax; domain=.capgo.app; secure`)
    expect(readStoredModularPricingSelection(env)).toBeNull()
  })

  test('a failed session write never lets an older selection win over the newer one', () => {
    const fail = () => {
      throw new Error('QuotaExceededError')
    }
    // The old value can still be removed, removal throws, or removal is not supported.
    for (const removal of ['works', 'throws', 'missing'] as const) {
      const store = new Map<string, string>()
      let full = false
      const env = {
        sessionStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => void (full ? fail() : store.set(key, value)),
          ...(removal === 'missing' ? {} : { removeItem: (key: string) => void (removal === 'throws' ? fail() : store.delete(key)) }),
        },
        document: { cookie: '', referrer: 'https://capgo.app/register/' },
        location: { hostname: 'capgo.app', protocol: 'https:', search: '' },
      }
      captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=payg&interval=monthly', env)
      expect(readStoredModularPricingSelection(env)?.scale).toBe('payg')

      full = true
      const newer = captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=growth&addons=custom_domain&interval=yearly', env)
      expect(newer?.scale).toBe('growth')
      expect(readStoredModularPricingSelection(env)).toEqual(newer)
      expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(removal !== 'works')
      // Two locale switches in a row: each restores the newer selection and writes it back.
      expect(captureModularPricingSelectionFromSearch('', env)).toEqual(newer)
      expect(captureModularPricingSelectionFromSearch('', env)).toEqual(newer)

      // Once storage accepts writes again, the session copy is trusted again.
      full = false
      const latest = captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=starter', env)
      expect(env.document.cookie).not.toContain('session_stale')
      expect(readStoredModularPricingSelection(env)).toEqual(latest)
    }
  })

  test('a failed session write in one tab does not make another tab lose its own selection', () => {
    // Both tabs share the cookie. Only the storage of the second tab stops accepting writes and removals.
    const document = { cookie: '', referrer: '' }
    const openTab = () => {
      const store = new Map<string, string>()
      const tab = { full: false }
      const guard = () => {
        if (tab.full) throw new Error('QuotaExceededError')
      }
      const sessionStorage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => (guard(), void store.set(key, value)),
        removeItem: (key: string) => (guard(), void store.delete(key)),
      }
      return { tab, env: { sessionStorage, document, location: { hostname: 'capgo.app', protocol: 'https:', search: '' } } }
    }
    const first = openTab()
    const second = openTab()
    const firstChoice = captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=growth&addons=custom_domain', first.env)
    captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=payg', second.env)
    second.tab.full = true
    const newer = captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=hyper', second.env)
    expect(document.cookie).toContain('session_stale')

    // The tab whose write failed skips its older copy, and the other tab keeps its own selection after the console.
    document.referrer = 'https://console.capgo.app/'
    expect(captureModularPricingSelectionFromSearch('', second.env)).toEqual(newer)
    expect(captureModularPricingSelectionFromSearch('', first.env)).toEqual(firstChoice)
  })

  test('identifies non-builder register links cleanly so clicking plan cards clears stale modular selections', () => {
    expect(isNonBuilderRegisterHref('/register/', 'https://capgo.app')).toBe(true)
    expect(isNonBuilderRegisterHref('/fr/register/', 'https://capgo.app')).toBe(true)
    expect(isNonBuilderRegisterHref('/register?ref=pricing', 'https://capgo.app')).toBe(true)
    expect(isNonBuilderRegisterHref('https://capgo.app/es/register/', 'https://capgo.app')).toBe(true)
    expect(isNonBuilderRegisterHref('/register/?pricing_exp=modular_pricing&scale=growth', 'https://capgo.app')).toBe(false)
    expect(isNonBuilderRegisterHref('/fr/pricing/', 'https://capgo.app')).toBe(false)
    expect(isNonBuilderRegisterHref('https://book.capgo.app/enterprise-inquiry/', 'https://capgo.app')).toBe(false)
    expect(isNonBuilderRegisterHref('', 'https://capgo.app')).toBe(false)
  })

  test('formats modular selection event properties and forwards selection onto console redirect URLs', () => {
    const selection = parseModularPricingSelection('?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit,custom_domain&interval=yearly')
    expect(toModularSelectionEventProps(selection)).toEqual({
      pricing_exp: 'modular_pricing',
      pricing_scale: 'growth',
      pricing_addons: 'custom_domain,sso_rbac_audit',
      pricing_interval: 'yearly',
    })
    expect(toModularSelectionEventProps(null)).toEqual({})

    expect(buildConsoleRedirectTarget('/app', selection)).toBe(
      '/app?pricing_exp=modular_pricing&scale=growth&addons=custom_domain%2Csso_rbac_audit&interval=yearly',
    )
    expect(buildConsoleRedirectTarget('/app', null)).toBe('/app')

    const decorated = decorateConsoleLoginUrl('https://console.capgo.app/login/', selection)
    const parsed = new URL(decorated)
    expect(parsed.origin).toBe('https://console.capgo.app')
    expect(parsed.pathname).toBe('/login/')
    expect(parsed.searchParams.get('to')).toBe(
      '/app?pricing_exp=modular_pricing&scale=growth&addons=custom_domain%2Csso_rbac_audit&interval=yearly',
    )
    expect(decorateConsoleLoginUrl('https://evil.example/login/', selection)).toBe('https://evil.example/login/')
  })

  test('parses pricing_exp query override strictly', () => {
    expect(parsePricingExpOverride('?pricing_exp=modular_pricing')).toBe('modular_pricing')
    expect(parsePricingExpOverride('?pricing_exp=control')).toBe('control')
    expect(parsePricingExpOverride('?pricing_exp=invalid')).toBeUndefined()
    expect(parsePricingExpOverride('')).toBeUndefined()
  })

  test('builds analytics payloads cleanly', () => {
    const payload = buildModularAnalyticsPayload('starter', ['sso_rbac_audit', 'compliance_legal'], 'monthly')
    expect(payload).toEqual({
      pricing_exp: 'modular_pricing',
      scale_id: 'starter',
      billing_period: 'monthly',
      selected_addons: 'sso_rbac_audit,compliance_legal',
      selected_addon_count: 2,
      active_bundle: 'security_delivery',
      estimated_monthly_usd: 163,
      estimated_annual_usd: 1630,
      bundle_savings_monthly_usd: 49,
    })
  })

  function mountModularBuilder() {
    type FakeEl = {
      tag: string
      attrs: Record<string, string>
      dataset: Record<string, string>
      textContent: string
      hidden: boolean
      children: FakeEl[]
      listeners: Record<string, Array<(event?: unknown) => void>>
      focus: () => void
      className: string
      classList: { toggle: (name: string, force?: boolean) => void }
      setAttribute: (k: string, v: string) => void
      getAttribute: (k: string) => string | null
      addEventListener: (ev: string, fn: (event?: unknown) => void) => void
      click: () => void
      appendChild: (child: FakeEl) => FakeEl
      replaceChildren: (...kids: FakeEl[]) => void
      querySelector: (sel: string) => FakeEl | null
      querySelectorAll: (sel: string) => FakeEl[]
    }

    let focused: FakeEl | null = null
    const toCamel = (attr: string) => attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    const matchesSel = (el: FakeEl, sel: string): boolean => {
      if (sel.startsWith('.')) return el.className.split(/\s+/).includes(sel.slice(1))
      const attrMatch = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/)
      if (!attrMatch) return false
      const [, attr, expected] = attrMatch
      if (expected === undefined) return attr in el.attrs
      return el.attrs[attr] === expected
    }
    const collect = (el: FakeEl, sel: string, out: FakeEl[] = []): FakeEl[] => {
      for (const child of el.children) {
        if (matchesSel(child, sel)) out.push(child)
        collect(child, sel, out)
      }
      return out
    }
    const makeEl = (tag: string, attrs: Record<string, string> = {}, text = '', className = ''): FakeEl => {
      const dataset: Record<string, string> = {}
      for (const [k, v] of Object.entries(attrs)) {
        if (k.startsWith('data-')) dataset[toCamel(k)] = v
      }
      const el: FakeEl = {
        tag,
        attrs: { ...attrs },
        dataset,
        textContent: text,
        hidden: 'hidden' in attrs,
        children: [],
        listeners: {},
        className,
        classList: { toggle() {} },
        setAttribute(k, v) {
          this.attrs[k] = v
          if (k.startsWith('data-')) this.dataset[toCamel(k)] = v
        },
        getAttribute(k) {
          return this.attrs[k] ?? null
        },
        addEventListener(ev, fn) {
          ;(this.listeners[ev] ??= []).push(fn)
        },
        click() {
          for (const fn of this.listeners.click ?? []) fn()
        },
        focus() {
          focused = el
        },
        appendChild(child) {
          this.children.push(child)
          return child
        },
        replaceChildren(...kids) {
          this.children = [...kids]
        },
        querySelector(sel) {
          return collect(this, sel)[0] ?? null
        },
        querySelectorAll(sel) {
          return collect(this, sel)
        },
      }
      return el
    }

    const root = makeEl('section', { 'data-modular-builder': '', 'data-initial-billing': 'yearly', 'data-initial-scale': 'starter' })
    const billingMonthlyBtn = makeEl('button', { 'data-builder-billing': 'monthly' })
    const billingYearlyBtn = makeEl('button', { 'data-builder-billing': 'yearly' })
    root.appendChild(billingMonthlyBtn)
    root.appendChild(billingYearlyBtn)

    const scaleBtns = new Map<string, FakeEl>()
    const frenchScales: Record<string, [string, string]> = {
      payg: ['À la carte', 'Crédits prépayés'],
      starter: ['Démarrage 2K', '2K MAU'],
      growth: ['Croissance 10K', '10K MAU'],
      scale: ['Échelle 100K', '100K MAU'],
      hyper: ['Hyper 1M', '1M MAU'],
    }
    for (const [id, [name, mau]] of Object.entries(frenchScales)) {
      const btn = makeEl('button', { 'data-scale-id': id })
      btn.appendChild(makeEl('span', { 'data-scale-name': '' }, name, 'modular-scale-name'))
      btn.appendChild(makeEl('span', { 'data-scale-price': id }, '$0'))
      btn.appendChild(makeEl('span', { 'data-scale-mau': '' }, mau, 'modular-scale-mau'))
      root.appendChild(btn)
      scaleBtns.set(id, btn)
    }

    const addonBtns = new Map<string, FakeEl>()
    const frenchAddons: Record<string, string> = {
      custom_domain: 'Domaine personnalisé',
      device_channels: 'Canaux par appareil',
      serving_regions: 'Régions de diffusion',
      build_speed: 'Vitesse de build (+2)',
      sso_rbac_audit: 'SSO, RBAC et journaux',
      compliance_legal: 'Conformité et juridique',
      managed_byoc: 'BYOC géré',
      sla_slack_selfhost: 'SLA, Slack et auto-hébergement',
    }
    for (const [id, name] of Object.entries(frenchAddons)) {
      const btn = makeEl('button', { 'data-addon-id': id })
      btn.appendChild(makeEl('span', { 'data-addon-name': '' }, name, 'modular-addon-name'))
      btn.appendChild(makeEl('span', { 'data-addon-price': id }, '$0'))
      btn.appendChild(makeEl('span', { 'data-addon-bonus-badge': '', hidden: '' }, 'Inclus gratuitement dans le pack'))
      root.appendChild(btn)
      addonBtns.set(id, btn)
    }

    const countZero = makeEl('span', { 'data-selected-count-variant': 'zero' }, '0 module sélectionné')
    const countOne = makeEl('span', { 'data-selected-count-variant': 'one', hidden: '' }, '1 module sélectionné')
    const countMany = makeEl('span', { 'data-selected-count-variant': 'many', hidden: '' })
    const countNum = makeEl('span', { 'data-selected-count-number': '' }, '2')
    countMany.appendChild(countNum)
    const notePayg = makeEl('span', { 'data-billing-note-variant': 'payg', hidden: '' }, 'Aucun abonnement mensuel')
    const noteYearly = makeEl('span', { 'data-billing-note-variant': 'yearly' })
    const noteYearlyAmt = makeEl('span', { 'data-billing-note-annual': '' }, '$140')
    noteYearly.appendChild(noteYearlyAmt)
    const noteMonthly = makeEl('span', { 'data-billing-note-variant': 'monthly', hidden: '' })
    const noteMonthlyAmt = makeEl('span', { 'data-billing-note-monthly': '' }, '$14')
    noteMonthly.appendChild(noteMonthlyAmt)
    const scaleLabel = makeEl('dt', { 'data-summary-scale-label': '' }, 'Démarrage 2K (2K MAU)')
    const scalePrice = makeEl('span', { 'data-summary-scale-price': '' }, '$12')
    const addonsEmpty = makeEl('p', { 'data-summary-addons-empty': '' }, 'Forfait d’usage seul. Ajoutez des modules à gauche.')
    const addonsList = makeEl('dl', { 'data-summary-addons-list': '' })
    const bundleBanner = makeEl('div', { 'data-bundle-banner': '', hidden: '' })
    const bundleSavingsAmt = makeEl('span', { 'data-bundle-savings-amount': '' }, '$0')
    const bundlePrice = makeEl('span', { 'data-bundle-price': '' }, '$149')
    const bundleAlaCarte = makeEl('span', { 'data-bundle-alacarte': '' }, '$0')
    const bundleSecName = makeEl('span', { 'data-bundle-name': 'security_delivery' }, 'Pack Sécurité & Livraison')
    const bundleEntName = makeEl('span', { 'data-bundle-name': 'enterprise_all_in', hidden: '' }, 'Pack Entreprise Tout-en-un')
    const bundleBonusMany = makeEl('span', { 'data-bundle-note': 'bonus-many', hidden: '' })
    const bundleBonusCount = makeEl('span', { 'data-bundle-bonus-count': '' }, '2')
    bundleBonusMany.appendChild(bundleBonusCount)
    for (const el of [bundleSavingsAmt, bundlePrice, bundleAlaCarte, bundleSecName, bundleEntName, bundleBonusMany]) {
      bundleBanner.appendChild(el)
    }
    const primaryCta = makeEl('a', { 'data-builder-primary-cta': '', href: '/fr/register/?pricing_exp=modular_pricing&scale=starter' })

    for (const el of [
      makeEl('span', { 'data-summary-total': '' }, '$12'),
      makeEl('span', { 'data-unit-per-month': '' }, '/mois'),
      countZero,
      countOne,
      countMany,
      notePayg,
      noteYearly,
      noteMonthly,
      scaleLabel,
      scalePrice,
      addonsEmpty,
      addonsList,
      bundleBanner,
      primaryCta,
    ]) {
      root.appendChild(el)
    }

    const builderAstro = readFileSync(new URL('../components/pricing/ModularAddonsBuilder.astro', import.meta.url), 'utf8')
    const scriptSource = builderAstro
      .split('<script>')[1]
      .split('</script>')[0]
      .replace(/^[ \t]*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
    const transpiled = new Bun.Transpiler({ loader: 'ts' }).transformSync(scriptSource)
    const posthogEvents: Array<[string, Record<string, unknown>]> = []
    const datafastEvents: Array<[string, Record<string, string>]> = []

    runInNewContext(transpiled, {
      addonDisplayMonthlyPrice,
      appendAttributionToUrl: (href: string) => href,
      buildModularAnalyticsPayload,
      buildModularRegisterUrl,
      calculateModularPricing,
      isModularAddonId,
      isUsageScaleId,
      MODULAR_ADDONS,
      MODULAR_USAGE_SCALES,
      readStoredAttribution: () => null,
      resolveModularRegisterBasePath,
      scaleDisplayMonthlyPrice,
      window: {
        location: { origin: 'https://capgo.app', href: 'https://capgo.app/fr/pricing/' },
        posthog: { capture: (event: string, props: Record<string, unknown>) => posthogEvents.push([event, props]) },
        datafast: (event: string, props: Record<string, string>) => datafastEvents.push([event, props]),
      },
      document: {
        readyState: 'complete',
        getElementById: () => null,
        querySelector: (sel: string) => (sel === '[data-modular-builder]' ? root : null),
        createElement: (tag: string) => makeEl(tag),
        createTextNode: (text: string) => makeEl('#text', {}, text),
      },
    })

    return {
      billingMonthlyBtn,
      billingYearlyBtn,
      scaleBtns,
      addonBtns,
      countZero,
      countOne,
      countMany,
      countNum,
      notePayg,
      noteYearly,
      noteMonthly,
      scaleLabel,
      addonsEmpty,
      addonsList,
      bundleBanner,
      bundleSavingsAmt,
      bundlePrice,
      bundleAlaCarte,
      bundleSecName,
      bundleEntName,
      bundleBonusMany,
      bundleBonusCount,
      primaryCta,
      posthogEvents,
      datafastEvents,
      focusedEl: () => focused,
    }
  }

  test('ModularAddonsBuilder script preserves server-translated French DOM text on initial render and interactions', () => {
    const {
      billingMonthlyBtn,
      scaleBtns,
      addonBtns,
      countZero,
      countOne,
      countMany,
      countNum,
      notePayg,
      noteYearly,
      noteMonthly,
      scaleLabel,
      addonsEmpty,
      addonsList,
      bundleBanner,
      bundleSecName,
      bundleEntName,
      bundleBonusMany,
      bundleBonusCount,
      primaryCta,
      posthogEvents,
      datafastEvents,
    } = mountModularBuilder()

    // Initial render preserves French scale label, French empty state, and localized register path
    expect(scaleLabel.textContent).toBe('Démarrage 2K (2K MAU)')
    expect(countZero.hidden).toBe(false)
    expect(countZero.textContent).toBe('0 module sélectionné')
    expect(addonsEmpty.hidden).toBe(false)
    expect(addonsEmpty.textContent).toBe('Forfait d’usage seul. Ajoutez des modules à gauche.')
    expect(noteYearly.hidden).toBe(false)
    expect(primaryCta.getAttribute('href')).toContain('/fr/register/?pricing_exp=modular_pricing')

    // Toggle scale to PAYG & billing to monthly -> keeps French scale & PAYG note
    scaleBtns.get('payg')!.click()
    expect(scaleLabel.textContent).toBe('À la carte (Crédits prépayés)')
    expect(notePayg.hidden).toBe(false)
    expect(noteYearly.hidden).toBe(true)

    // Switch back to Growth + monthly + single addon -> French addon name & /mois unit
    scaleBtns.get('growth')!.click()
    billingMonthlyBtn.click()
    addonBtns.get('custom_domain')!.click()
    expect(scaleLabel.textContent).toBe('Croissance 10K (10K MAU)')
    expect(noteMonthly.hidden).toBe(false)
    expect(countOne.hidden).toBe(false)
    expect(addonsEmpty.hidden).toBe(true)
    expect(addonsList.children[0].children[0].textContent).toBe('Domaine personnalisé')
    expect(addonsList.children[0].children[1].children[0].textContent).toBe('+$19/mois')

    // Trigger Security & Delivery auto-bundle -> French bundle name & count, no English overwrite
    addonBtns.get('sso_rbac_audit')!.click()
    addonBtns.get('compliance_legal')!.click()
    expect(countMany.hidden).toBe(false)
    expect(countNum.textContent).toBe('3')
    expect(bundleBanner.hidden).toBe(false)
    expect(bundleSecName.hidden).toBe(false)
    expect(bundleEntName.hidden).toBe(true)
    expect(bundleBonusMany.hidden).toBe(false)
    expect(bundleBonusCount.textContent).toBe('2')
    expect(addonsList.children[0].children[0].textContent).toBe('Pack Sécurité & Livraison')

    // Trigger Enterprise All-In auto-bundle -> switches visible French bundle name
    addonBtns.get('managed_byoc')!.click()
    addonBtns.get('sla_slack_selfhost')!.click()
    expect(bundleEntName.hidden).toBe(false)
    expect(bundleSecName.hidden).toBe(true)
    expect(addonsList.children[0].children[0].textContent).toBe('Pack Entreprise Tout-en-un')

    // DataFast accepts at most 10 custom parameters per event; PostHog keeps the full payload.
    primaryCta.click()
    expect(datafastEvents.map(([event]) => event)).toEqual([...Array(5).fill('pricing_web_addon_toggled'), 'pricing_web_builder_cta_clicked'])
    expect(Math.max(...datafastEvents.map(([, props]) => Object.keys(props).length))).toBeLessThanOrEqual(10)
    expect(datafastEvents[0][1]).toMatchObject({ addon_id: 'custom_domain', selected: 'true', selected_addons: 'custom_domain' })
    expect(posthogEvents[0][1]).toMatchObject({ addon_id: 'custom_domain', selected: true, selected_addon_count: 1 })
  })

  test('bundle banner compares covered a-la-carte price ($198, not $347) beside $149 when standalone Managed BYOC is also selected', () => {
    const { billingMonthlyBtn, billingYearlyBtn, addonBtns, bundleBanner, bundlePrice, bundleAlaCarte, bundleSavingsAmt, bundleSecName } =
      mountModularBuilder()

    billingMonthlyBtn.click()
    addonBtns.get('sso_rbac_audit')!.click()
    addonBtns.get('compliance_legal')!.click()
    addonBtns.get('managed_byoc')!.click()

    expect(bundleBanner.hidden).toBe(false)
    expect(bundleSecName.hidden).toBe(false)
    expect(bundlePrice.textContent).toBe('$149')
    expect(bundleAlaCarte.textContent).toBe('$198')
    expect(bundleSavingsAmt.textContent).toBe('$49')

    // Yearly billing keeps covered a-la-carte ($165) - bundle ($124) = savings ($41) consistent.
    billingYearlyBtn.click()
    expect(bundlePrice.textContent).toBe('$124')
    expect(bundleAlaCarte.textContent).toBe('$165')
    expect(bundleSavingsAmt.textContent).toBe('$41')
  })

  test('bundle banner savings always equals shown covered a-la-carte minus shown bundle price on yearly and monthly billing', () => {
    const { billingMonthlyBtn, billingYearlyBtn, addonBtns, bundleBanner, bundlePrice, bundleAlaCarte, bundleSavingsAmt, addonsList } = mountModularBuilder()

    // Previously-drifting yearly combo (Enterprise All-In): Serving Regions ($29) + Build Speed ($29) + SSO ($99) + SLA ($249) = $406/mo.
    // Yearly rounds $406 -> $338 and $399 -> $333, so displayed savings must be 338 - 333 = $5 (not Math.round(7 * 10 / 12) = $6).
    for (const id of ['serving_regions', 'build_speed', 'sso_rbac_audit', 'sla_slack_selfhost']) {
      addonBtns.get(id)!.click()
    }
    expect(bundleBanner.hidden).toBe(false)
    expect(bundleAlaCarte.textContent).toBe('$338')
    expect(bundlePrice.textContent).toBe('$333')
    expect(bundleSavingsAmt.textContent).toBe('$5')

    // Monthly billing matches exact integer difference: $406 - $399 = $7.
    billingMonthlyBtn.click()
    expect(bundleAlaCarte.textContent).toBe('$406')
    expect(bundlePrice.textContent).toBe('$399')
    expect(bundleSavingsAmt.textContent).toBe('$7')

    // Toggling back to yearly keeps arithmetic consistent.
    billingYearlyBtn.click()
    expect(Number(bundleSavingsAmt.textContent.slice(1))).toBe(Number(bundleAlaCarte.textContent.slice(1)) - Number(bundlePrice.textContent.slice(1)))

    // Switching to Security & Delivery + standalone Build Speed bills Build Speed (+$29/mo) separately ($149 + $29 = $178/mo).
    for (const id of ['serving_regions', 'sla_slack_selfhost']) {
      addonBtns.get(id)!.click()
    }
    addonBtns.get('compliance_legal')!.click()
    billingMonthlyBtn.click()
    expect(bundleBanner.hidden).toBe(false)
    expect(bundleAlaCarte.textContent).toBe('$198')
    expect(bundlePrice.textContent).toBe('$149')
    expect(bundleSavingsAmt.textContent).toBe('$49')
    expect(addonsList.children).toHaveLength(2)
    expect(addonsList.children[1].children[0].textContent).toBe('Vitesse de build (+2)')
    expect(addonsList.children[1].children[1].children[0].textContent).toBe('+$29/mois')
  })

  test('billing and usage scale radio groups have one Tab stop and follow the arrow keys', () => {
    const { billingMonthlyBtn, billingYearlyBtn, scaleBtns, focusedEl } = mountModularBuilder()
    const scales = [...scaleBtns.values()]
    const billing = [billingMonthlyBtn, billingYearlyBtn]
    type Radio = (typeof scales)[number]
    let prevented = 0
    const press = (el: Radio, key: string, modifiers = {}) => {
      for (const fn of el.listeners.keydown ?? []) fn({ key, preventDefault: () => prevented++, ...modifiers })
    }
    const expectCurrent = (group: Radio[], el: Radio) => {
      expect(group.filter((item) => item.attrs.tabindex === '0')).toEqual([el])
      expect(group.filter((item) => item.attrs['aria-checked'] === 'true')).toEqual([el])
    }
    expectCurrent(scales, scaleBtns.get('starter')!)
    expectCurrent(billing, billingYearlyBtn)

    for (const [from, key, to] of [
      ['starter', 'ArrowRight', 'growth'],
      ['growth', 'ArrowDown', 'scale'],
      ['scale', 'ArrowUp', 'growth'],
      ['growth', 'ArrowLeft', 'starter'],
      ['starter', 'ArrowLeft', 'payg'],
      ['payg', 'ArrowLeft', 'hyper'],
      ['hyper', 'ArrowRight', 'payg'],
    ]) {
      press(scaleBtns.get(from)!, key)
      expect(focusedEl()).toBe(scaleBtns.get(to)!)
      expectCurrent(scales, scaleBtns.get(to)!)
    }
    press(billingYearlyBtn, 'ArrowLeft')
    expect(focusedEl()).toBe(billingMonthlyBtn)
    expectCurrent(billing, billingMonthlyBtn)
    expect(prevented).toBe(8)

    // Other keys and browser shortcuts such as Alt+Left stay untouched.
    press(billingMonthlyBtn, 'Tab')
    press(billingMonthlyBtn, 'ArrowLeft', { altKey: true })
    expect(prevented).toBe(8)
    expectCurrent(billing, billingMonthlyBtn)
  })
})

test('expired sessionStorage modular selection is rejected and cleared after 30 minutes instead of writing a fresh cookie', () => {
  const store = new Map<string, string>()
  let currentTime = 1_700_000_000_000
  let cookieWrites = 0
  let cookieJar = ''
  const env = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    document: {
      referrer: 'https://capgo.app/register/',
      get cookie() {
        return cookieJar
      },
      set cookie(value: string) {
        cookieWrites++
        cookieJar = value
      },
    },
    location: { hostname: 'capgo.app', protocol: 'https:', search: '' },
    now: () => currentTime,
  }

  const captured = captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=growth&addons=custom_domain&interval=yearly', env)
  expect(captured?.scale).toBe('growth')
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(true)

  // Still valid just before the 30-minute cutoff (even if the cookie is cleared).
  currentTime += MODULAR_SELECTION_TTL_MS - 1
  cookieJar = ''
  expect(readStoredModularPricingSelection(env)).toEqual(captured)

  // Once 30 minutes have elapsed and the cookie has expired, a locale switch on /register/ must NOT restore or rewrite a cookie.
  currentTime += 1
  const writesBefore = cookieWrites
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)
  expect(cookieWrites).toBe(writesBefore)
  expect(cookieJar).toBe('')
})

test('a plain plan CTA from the pricing page clears an older stored stack', () => {
  const store = new Map<string, string>()
  const doc = { cookie: '', referrer: 'https://capgo.app/pricing/' }
  const env = {
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    document: doc,
    location: { hostname: 'capgo.app', protocol: 'https:' },
  }
  const stack = '?pricing_exp=modular_pricing&scale=growth&addons=custom_domain'
  for (const referrer of ['https://capgo.app/pricing/', 'https://capgo.app/fr/pricing/']) {
    doc.referrer = referrer
    expect(captureModularPricingSelectionFromSearch(stack, env)?.scale).toBe('growth')
    doc.referrer = 'https://capgo.app/register/'
    expect(captureModularPricingSelectionFromSearch('', env)?.scale).toBe('growth')
    doc.referrer = referrer
    expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
    expect(store.size).toBe(0)
    expect(doc.cookie).toContain('max-age=0')
  }
})

test('ignores scale or add-ons that do not come from the modular builder', () => {
  for (const search of ['?scale=growth&addons=custom_domain', '?pricing_exp=control&scale=growth', '?pricing_exp=modular_pricing', '?pricing_exp=modular_pricing&scale=constructor']) {
    expect(parseModularPricingSelection(search)).toBeNull()
  }
})

test('restores locale-switch selection under Referrer-Policy: strict-origin via one-shot sessionStorage handoff', () => {
  const store = new Map<string, string>()
  let currentTime = 1_700_000_000_000
  let cookieJar = ''
  const doc = {
    referrer: 'https://capgo.app/',
    get cookie() {
      return cookieJar
    },
    set cookie(value: string) {
      cookieJar = value.split(';')[0]
    },
  }
  const location = { hostname: 'capgo.app', origin: 'https://capgo.app', pathname: '/register/', protocol: 'https:', search: '' }
  const env = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    document: doc,
    location,
    now: () => currentTime,
  }

  const captured = captureModularPricingSelectionFromSearch(
    '?pricing_exp=modular_pricing&scale=growth&addons=custom_domain,sso_rbac_audit&interval=yearly',
    env,
  )
  expect(captured?.scale).toBe('growth')

  // Clicking a language link records a short-lived one-shot handoff targeting /fr/register.
  const targetPath = resolveModularLocaleSwitchTargetPath('/fr/register/', 'https://capgo.app')
  expect(targetPath).toBe('/fr/register')
  expect(markModularPricingLocaleSwitch(targetPath, env)).toBe(true)
  expect(store.has(MODULAR_LOCALE_SWITCH_STORAGE_KEY)).toBe(true)

  // Under Referrer-Policy: strict-origin, document.referrer only has the origin ("https://capgo.app/").
  location.pathname = '/fr/register/'
  doc.referrer = 'https://capgo.app/'
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)
  // The handoff token is consumed immediately on read.
  expect(store.has(MODULAR_LOCALE_SWITCH_STORAGE_KEY)).toBe(false)

  // An unrelated arrival on /register/ with origin-only referrer (no handoff token) clears the stored selection.
  location.pathname = '/register/'
  doc.referrer = 'https://capgo.app/'
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)
  expect(cookieJar).toBe(`${MODULAR_SELECTION_COOKIE_NAME}=`)

  // Re-capture and verify mismatched-target and expired tokens do NOT restore the selection.
  expect(captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=scale', env)?.scale).toBe('scale')
  expect(markModularPricingLocaleSwitch('/de/register/', env)).toBe(true)
  location.pathname = '/fr/register/'
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_LOCALE_SWITCH_STORAGE_KEY)).toBe(false)
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)

  expect(captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=hyper', env)?.scale).toBe('hyper')
  expect(markModularPricingLocaleSwitch('/es/register/', env)).toBe(true)
  currentTime += MODULAR_LOCALE_SWITCH_TTL_MS
  location.pathname = '/es/register/'
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_LOCALE_SWITCH_STORAGE_KEY)).toBe(false)
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)

  // Clearing handoff explicitly and target-path validation for non-register / cross-origin links.
  expect(markModularPricingLocaleSwitch('/ja/register', env)).toBe(true)
  clearModularPricingLocaleSwitch(env)
  expect(consumeModularPricingLocaleSwitch('/ja/register/', env)).toBe(false)
  expect(resolveModularLocaleSwitchTargetPath('/pricing/', 'https://capgo.app')).toBeNull()
  expect(resolveModularLocaleSwitchTargetPath('https://evil.example/fr/register/', 'https://capgo.app')).toBeNull()
  expect(resolveModularLocaleSwitchTargetPath('/FR/Register', 'https://capgo.app')).toBe('/fr/register')
})

test('preserves restored modular selection across same-path reloads and back/forward under Referrer-Policy: strict-origin', () => {
  const store = new Map<string, string>()
  let currentTime = 1_700_000_000_000
  let cookieJar = ''
  let cookieWrites = 0
  let navType: string = 'navigate'
  const doc = {
    referrer: 'https://capgo.app/',
    get cookie() {
      return cookieJar
    },
    set cookie(value: string) {
      cookieWrites++
      cookieJar = value.split(';')[0]
    },
  }
  const location = { hostname: 'capgo.app', origin: 'https://capgo.app', pathname: '/register/', protocol: 'https:', search: '' }
  const performance = {
    getEntriesByType: (type: string) => (type === 'navigation' ? [{ type: navType }] : []),
  }
  const env = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    document: doc,
    location,
    performance,
    now: () => currentTime,
  }

  expect(getCurrentNavigationType({ performance })).toBe('navigate')
  expect(
    getCurrentNavigationType({
      performance: {
        getEntriesByType: () => {
          throw new Error('restricted')
        },
      },
    }),
  ).toBeNull()
  expect(getCurrentNavigationType({ performance: { getEntriesByType: () => [{ type: 'unknown' }] } })).toBeNull()

  // 1. Capture from builder params on /register/, then switch locale to /fr/register/.
  const captured = captureModularPricingSelectionFromSearch(
    '?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit&interval=monthly',
    env,
  )
  expect(captured).toEqual({
    pricing_exp: 'modular_pricing',
    scale: 'growth',
    addons: ['sso_rbac_audit'],
    interval: 'monthly',
  })
  expect(store.get(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe('/register')

  expect(markModularPricingLocaleSwitch('/fr/register/', env)).toBe(true)
  location.pathname = '/fr/register/'
  doc.referrer = 'https://capgo.app/'
  navType = 'navigate'
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)
  expect(store.has(MODULAR_LOCALE_SWITCH_STORAGE_KEY)).toBe(false)
  expect(store.get(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe('/fr/register')

  // 2. Reload /fr/register/ twice with origin-only referrer ("https://capgo.app/") -> selection survives both reloads.
  navType = 'reload'
  expect(getCurrentNavigationType({ performance })).toBe('reload')
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)
  expect(store.get(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe('/fr/register')
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)

  // 3. Back/forward return to /fr/register/ with origin-only referrer -> selection survives (via performance AND explicit arg).
  navType = 'back_forward'
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)
  navType = 'navigate'
  expect(captureModularPricingSelectionFromSearch('', env, 'back_forward')).toEqual(captured)

  // 4. Subsequent locale switch /fr/register/ -> /de/register/ updates active path and survives reload on /de/register/.
  expect(markModularPricingLocaleSwitch('/de/register/', env)).toBe(true)
  location.pathname = '/de/register/'
  navType = 'navigate'
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)
  expect(store.get(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe('/de/register')
  navType = 'reload'
  expect(captureModularPricingSelectionFromSearch('', env)).toEqual(captured)

  // 5. Reloading a DIFFERENT register path (/fr/register/ while active path is /de/register) clears selection and returns null.
  location.pathname = '/fr/register/'
  navType = 'reload'
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)
  expect(store.has(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe(false)

  // 6. Unrelated 'navigate' arrival on the same path (/fr/register/) clears BOTH stored selection and active path;
  //    a following reload must stay null.
  location.pathname = '/fr/register/'
  navType = 'navigate'
  expect(captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=starter', env)?.scale).toBe('starter')
  expect(store.get(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe('/fr/register')
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)
  expect(store.has(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe(false)
  navType = 'reload'
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()

  // 7. Expired selection (>30 min) on same-path reload clears activeRegisterPath without rewriting the cookie.
  navType = 'navigate'
  expect(captureModularPricingSelectionFromSearch('?pricing_exp=modular_pricing&scale=scale', env)?.scale).toBe('scale')
  expect(store.get(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe('/fr/register')
  cookieJar = ''
  currentTime += MODULAR_SELECTION_TTL_MS
  navType = 'reload'
  const writesBeforeExpiry = cookieWrites
  expect(captureModularPricingSelectionFromSearch('', env)).toBeNull()
  expect(store.has(MODULAR_ACTIVE_REGISTER_PATH_STORAGE_KEY)).toBe(false)
  expect(store.has(MODULAR_SELECTION_STORAGE_KEY)).toBe(false)
  expect(cookieWrites).toBe(writesBeforeExpiry)
})
