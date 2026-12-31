import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import {
  appendAttributionToUrl,
  buildFirstTouchAttribution,
  captureFirstTouchFromLocation,
  classifyFirstTouchType,
  decorateAttributionLinks,
  deriveSignupSource,
  deserializeAttribution,
  getSignupAttributionForEvents,
  getSignupUserMetadataForRegistration,
  hasAttributionValues,
  hasDirectOffer,
  isOfferFresh,
  isRegisterOrConsoleLink,
  isRegistrationLink,
  mergeAttribution,
  mergeFirstTouch,
  mergeStoredAttributionSlices,
  normalizeFirstTouchPath,
  normalizeOffer,
  parseAttributionFromSearch,
  signupPluginFromRef,
  toPostHogAttributionProps,
} from '../src/lib/attribution'

test('parseAttributionFromSearch reads ref and utm params', () => {
  expect(parseAttributionFromSearch('?ref=plugin_foo&utm_source=github&utm_medium=readme&utm_campaign=launch')).toEqual({
    ref: 'plugin_foo',
    utm_source: 'github',
    utm_medium: 'readme',
    utm_campaign: 'launch',
  })
})

test('mergeStoredAttributionSlices keeps localStorage first touch when cookie only has ref', () => {
  expect(mergeStoredAttributionSlices({ ref: 'plugin_foo' }, { first_touch_type: 'plugin', first_touch_path: '/plugins/foo/' })).toEqual({
    ref: 'plugin_foo',
    first_touch_type: 'plugin',
    first_touch_path: '/plugins/foo/',
  })
})

test('mergeStoredAttributionSlices reclassifies legacy login other pairs', () => {
  expect(mergeStoredAttributionSlices({ first_touch_type: 'other', first_touch_path: '/login/' }, null)).toEqual({
    first_touch_type: 'console',
    first_touch_path: '/login/',
  })
})

test('mergeFirstTouch backfills first touch without overwriting ref', () => {
  const existing = { ref: 'plugin_first' }
  const fromUrl = {
    ref: 'plugin_second',
    utm_source: 'x',
    first_touch_type: 'plugin',
    first_touch_path: '/plugins/foo/',
  }
  expect(mergeFirstTouch(existing, fromUrl)).toEqual({
    ref: 'plugin_first',
    utm_source: 'x',
    first_touch_type: 'plugin',
    first_touch_path: '/plugins/foo/',
  })
})

test('classifyFirstTouchType maps marketing paths', () => {
  expect(classifyFirstTouchType('/')).toBe('home')
  expect(classifyFirstTouchType('/pricing/')).toBe('pricing')
  expect(classifyFirstTouchType('/blog/my-post/')).toBe('blog')
  expect(classifyFirstTouchType('/docs/plugins/foo/')).toBe('docs')
  expect(classifyFirstTouchType('/plugins/capacitor-updater/')).toBe('plugin')
  expect(classifyFirstTouchType('/solutions/enterprise/')).toBe('solutions')
  expect(classifyFirstTouchType('/contact/')).toBe('other')
})

test('normalizeFirstTouchPath strips locale prefix', () => {
  expect(normalizeFirstTouchPath('/de/blog/my-post/')).toBe('/blog/my-post/')
})

test('buildFirstTouchAttribution merges query params and landing path', () => {
  expect(buildFirstTouchAttribution('?ref=plugin_x', '/fr/plugins/foo/')).toEqual({
    ref: 'plugin_x',
    first_touch_type: 'plugin',
    first_touch_path: '/plugins/foo/',
  })
})

test('signupPluginFromRef strips plugin_ prefix', () => {
  expect(signupPluginFromRef('plugin_capacitor-updater')).toBe('capacitor-updater')
  expect(signupPluginFromRef('newsletter')).toBeUndefined()
})

test('deriveSignupSource prefers ref then utm then internal page labels', () => {
  expect(deriveSignupSource({ ref: 'plugin_foo' })).toBe('plugin_foo')
  expect(deriveSignupSource({ utm_source: 'newsletter', first_touch_type: 'home', first_touch_path: '/' })).toBe('newsletter')
  expect(
    deriveSignupSource({
      first_touch_type: 'blog',
      first_touch_path: '/blog/live-updates/',
    }),
  ).toBe('blog:live-updates')
  expect(deriveSignupSource({ first_touch_type: 'console', first_touch_path: '/login/' })).toBe('console')
  expect(deriveSignupSource({ first_touch_type: 'cli', first_touch_path: '/login-cli/' })).toBe('cli')
  expect(
    deriveSignupSource({
      first_touch_type: 'docs',
      first_touch_path: '/docs/plugins/install-referrer/',
    }),
  ).toBe('docs:plugins/install-referrer')
})

test('toPostHogAttributionProps maps first-touch fields', () => {
  expect(
    toPostHogAttributionProps({
      ref: 'plugin_foo',
      utm_source: 'gh',
      utm_medium: 'readme',
      utm_campaign: 'q1',
      first_touch_type: 'plugin',
      first_touch_path: '/plugins/foo/',
    }),
  ).toEqual({
    signup_ref: 'plugin_foo',
    signup_plugin: 'foo',
    first_utm_source: 'gh',
    first_utm_medium: 'readme',
    first_utm_campaign: 'q1',
    first_touch_type: 'plugin',
    first_touch_path: '/plugins/foo/',
    signup_source: 'plugin_foo',
  })
})

test('deserializeAttribution ignores unknown keys', () => {
  expect(deserializeAttribution('{"ref":"plugin_x","email":"secret@x.com"}')).toEqual({ ref: 'plugin_x' })
})

test('isRegisterOrConsoleLink matches register and console urls', () => {
  expect(isRegisterOrConsoleLink('/register/')).toBe(true)
  expect(isRegisterOrConsoleLink('/de/register/', 'https://capgo.app/de/pricing/')).toBe(true)
  expect(isRegisterOrConsoleLink('https://console.capgo.app/login/')).toBe(true)
  expect(isRegisterOrConsoleLink('/pricing/')).toBe(false)
  expect(isRegisterOrConsoleLink('https://other.example/register/')).toBe(false)
  expect(isRegisterOrConsoleLink('https://console.capgo.app.other.example/login/')).toBe(false)
})

test('appendAttributionToUrl preserves locale-relative register links', () => {
  const data = { ref: 'plugin_a' }
  expect(appendAttributionToUrl('register/', data, 'https://capgo.app/de/pricing/')).toBe('register/?ref=plugin_a&signup_source=plugin_a')
})

test('appendAttributionToUrl adds missing params without overwriting', () => {
  const data = {
    ref: 'plugin_a',
    utm_source: 'github',
    first_touch_type: 'blog',
    first_touch_path: '/blog/post/',
  }
  expect(appendAttributionToUrl('/register/', data)).toBe(
    '/register/?ref=plugin_a&utm_source=github&first_touch_type=blog&first_touch_path=%2Fblog%2Fpost%2F&signup_source=plugin_a',
  )
  expect(appendAttributionToUrl('/register/?ref=existing', data)).toBe(
    '/register/?ref=existing&utm_source=github&first_touch_type=blog&first_touch_path=%2Fblog%2Fpost%2F&signup_source=plugin_a',
  )
  expect(appendAttributionToUrl('https://console.capgo.app/login/', data)).toBe(
    'https://console.capgo.app/login/?ref=plugin_a&utm_source=github&first_touch_type=blog&first_touch_path=%2Fblog%2Fpost%2F&signup_source=plugin_a',
  )
})

test('appendAttributionToUrl adds signup_source from landing page when ref is absent', () => {
  const data = {
    first_touch_type: 'pricing',
    first_touch_path: '/pricing/',
  }
  expect(appendAttributionToUrl('/register/', data)).toBe('/register/?first_touch_type=pricing&first_touch_path=%2Fpricing%2F&signup_source=pricing')
})

const NOW = Date.parse('2026-06-01T00:00:00.000Z')
const NOW_ISO = new Date(NOW).toISOString()
const DAY_MS = 24 * 60 * 60 * 1000
const RECENT_ISO = new Date(Date.now() - DAY_MS).toISOString()

test('parseAttributionFromSearch accepts offer=trial_card and legacy offer=direct and stamps the capture time', () => {
  expect(parseAttributionFromSearch('?offer=trial_card&utm_source=google', NOW)).toEqual({ utm_source: 'google', offer: 'trial_card', offer_at: NOW_ISO })
  expect(parseAttributionFromSearch('?offer=direct&utm_source=google', NOW)).toEqual({ utm_source: 'google', offer: 'trial_card', offer_at: NOW_ISO })
  expect(parseAttributionFromSearch('?offer=%20direct%20')).toEqual({})
  expect(parseAttributionFromSearch('?offer=%20trial_card%20')).toEqual({})
  expect(parseAttributionFromSearch('?offer=free')).toEqual({})
  expect(parseAttributionFromSearch('?offer=DIRECT')).toEqual({})
  expect(parseAttributionFromSearch('?offer=TRIAL_CARD')).toEqual({})
  expect(parseAttributionFromSearch('?offer=')).toEqual({})
})

test('normalizeOffer accepts trial_card and legacy direct and ignores everything else', () => {
  expect(normalizeOffer('trial_card')).toBe('trial_card')
  expect(normalizeOffer('direct')).toBe('trial_card')
  expect(normalizeOffer(' direct ')).toBeUndefined()
  expect(normalizeOffer(' trial_card ')).toBeUndefined()
  expect(normalizeOffer('Direct')).toBeUndefined()
  expect(normalizeOffer('trial')).toBeUndefined()
  expect(normalizeOffer(undefined)).toBeUndefined()
  expect(normalizeOffer(1)).toBeUndefined()
})

test('offer alone counts as attribution worth persisting', () => {
  expect(hasAttributionValues({ offer: 'trial_card' })).toBe(true)
  expect(hasAttributionValues({ offer: 'direct' })).toBe(true)
  expect(hasDirectOffer({ offer: 'trial_card' })).toBe(true)
  expect(hasDirectOffer({ offer: 'direct' })).toBe(true)
  expect(hasDirectOffer({ ref: 'x' })).toBe(false)
  expect(hasDirectOffer(null)).toBe(false)
})

test('isOfferFresh expires offers 180 days after capture', () => {
  expect(isOfferFresh(NOW_ISO, NOW)).toBe(true)
  expect(isOfferFresh(new Date(NOW - 179 * DAY_MS).toISOString(), NOW)).toBe(true)
  expect(isOfferFresh(new Date(NOW - 180 * DAY_MS).toISOString(), NOW)).toBe(false)
  expect(isOfferFresh(new Date(NOW + 30 * DAY_MS).toISOString(), NOW)).toBe(false)
  expect(isOfferFresh(undefined, NOW)).toBe(false)
  expect(isOfferFresh('not-a-date', NOW)).toBe(false)
})

test('deserializeAttribution keeps a fresh offer and normalizes legacy direct, dropping unknown, untimestamped or expired offers', () => {
  const stored = { offer: 'trial_card', offer_at: NOW_ISO, first_touch_type: 'solutions', first_touch_path: '/solutions/build-without-mac/' }
  const legacyStored = { offer: 'direct', offer_at: NOW_ISO, first_touch_type: 'solutions', first_touch_path: '/solutions/build-without-mac/' }
  expect(deserializeAttribution(JSON.stringify(stored), NOW)).toEqual(stored)
  expect(deserializeAttribution(JSON.stringify(legacyStored), NOW)).toEqual(stored)
  expect(deserializeAttribution(JSON.stringify(stored), NOW + 181 * DAY_MS)).toEqual({
    first_touch_type: 'solutions',
    first_touch_path: '/solutions/build-without-mac/',
  })
  expect(deserializeAttribution('{"offer":"direct"}', NOW)).toBeNull()
  expect(deserializeAttribution('{"offer":"trial_card"}', NOW)).toBeNull()
  expect(deserializeAttribution('{"offer":"free","ref":"x"}')).toEqual({ ref: 'x' })
  expect(deserializeAttribution('{"offer":"free"}')).toBeNull()
})

test('mergeAttribution keeps first-touch fields and survives navigation to /register', () => {
  const landing = buildFirstTouchAttribution('?offer=direct&utm_source=google', '/live-update/', NOW)
  const stored = mergeAttribution(null, landing, NOW)
  expect(stored).toEqual({ offer: 'trial_card', offer_at: NOW_ISO, utm_source: 'google', first_touch_type: 'other', first_touch_path: '/live-update/' })
  // Second page view on /register/ without query params keeps the stored offer.
  expect(mergeAttribution(stored, buildFirstTouchAttribution('', '/register/', NOW + DAY_MS), NOW + DAY_MS)).toEqual(stored)
  // Revisiting with ?offer=direct or ?offer=trial_card does not renew the capture time.
  expect(mergeAttribution(stored, buildFirstTouchAttribution('?offer=direct', '/', NOW + 100 * DAY_MS), NOW + 100 * DAY_MS).offer_at).toBe(NOW_ISO)
  expect(mergeAttribution(stored, buildFirstTouchAttribution('?offer=trial_card', '/', NOW + 100 * DAY_MS), NOW + 100 * DAY_MS).offer_at).toBe(NOW_ISO)
  // Past 180 days the stored offer is dropped; a new ad click starts a new window.
  const later = NOW + 200 * DAY_MS
  expect(mergeAttribution(stored, buildFirstTouchAttribution('', '/', later), later).offer).toBeUndefined()
  expect(mergeAttribution(stored, buildFirstTouchAttribution('?offer=direct', '/', later), later).offer_at).toBe(new Date(later).toISOString())
  // An organic first touch later picks up the ad offer.
  expect(mergeAttribution({ first_touch_type: 'home', first_touch_path: '/' }, { offer: 'direct', offer_at: NOW_ISO }, NOW)).toEqual({
    first_touch_type: 'home',
    first_touch_path: '/',
    offer: 'trial_card',
    offer_at: NOW_ISO,
  })
  // Garbage incoming offers are ignored.
  expect(mergeAttribution({ ref: 'x' }, { offer: 'free' })).toEqual({ ref: 'x' })
})

test('mergeStoredAttributionSlices reads offer from either cookie or localStorage', () => {
  expect(mergeStoredAttributionSlices(null, { offer: 'trial_card', offer_at: RECENT_ISO })).toEqual({ offer: 'trial_card', offer_at: RECENT_ISO })
  expect(mergeStoredAttributionSlices({ offer: 'direct', offer_at: RECENT_ISO }, null)).toEqual({ offer: 'trial_card', offer_at: RECENT_ISO })
})

test('toPostHogAttributionProps exposes signup_offer', () => {
  expect(toPostHogAttributionProps({ offer: 'direct', utm_source: 'google' })).toEqual({
    first_utm_source: 'google',
    signup_source: 'google',
    signup_offer: 'trial_card',
  })
})

test('appendAttributionToUrl forwards offer=trial_card to register and console links', () => {
  expect(appendAttributionToUrl('/register/', { offer: 'direct', offer_at: NOW_ISO })).toBe('/register/?offer=trial_card')
  expect(appendAttributionToUrl('https://console.capgo.app/login/', { offer: 'trial_card', utm_source: 'google' })).toBe(
    'https://console.capgo.app/login/?utm_source=google&offer=trial_card&signup_source=google',
  )
})

function runAttributionInlineScript(search, pathname, cookie, store, options = {}) {
  const { serverOfferMode = null, sessionStore = new Map(), throwSessionStorage = false, allowCookies = true, throwCookies = false, hash = '' } = options
  const source = readFileSync(new URL('../src/components/Attribution.astro', import.meta.url), 'utf8')
  const script = source.match(/<script[\s\S]*?define:vars[\s\S]*?>([\s\S]*?)<\/script>/)[1]
  const attrs = {}
  if (serverOfferMode !== null) attrs['data-offer-mode'] = serverOfferMode
  let currentCookie = allowCookies ? cookie || '' : ''
  const writtenCookies = []
  let reloads = 0
  const replaces = []
  const document = {
    get cookie() {
      if (throwCookies) throw new Error('SecurityError')
      return allowCookies ? currentCookie : ''
    },
    set cookie(value) {
      if (throwCookies) throw new Error('SecurityError')
      if (!allowCookies) return
      writtenCookies.push(value)
      const pair = value.split(';')[0]
      const key = pair.split('=')[0]
      const parts = currentCookie
        .split(';')
        .map((part) => part.trim())
        .filter((part) => part && !part.startsWith(`${key}=`))
      parts.push(pair)
      currentCookie = parts.join('; ')
    },
    documentElement: {
      getAttribute: (name) => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => {
        attrs[name] = value
      },
    },
  }
  const sessionStorage = {
    getItem: (key) => {
      if (throwSessionStorage) throw new Error('blocked')
      return sessionStore.has(key) ? sessionStore.get(key) : null
    },
    setItem: (key, value) => {
      if (throwSessionStorage) throw new Error('blocked')
      sessionStore.set(key, String(value))
    },
    removeItem: (key) => {
      if (throwSessionStorage) throw new Error('blocked')
      sessionStore.delete(key)
    },
  }
  runInNewContext(script, {
    cookieName: 'capgo_attribution',
    storageKey: 'capgo_attribution',
    maxAge: 180 * 86400,
    offerParam: 'offer',
    directOffer: 'trial_card',
    legacyDirectOffer: 'direct',
    URL,
    URLSearchParams,
    location: {
      href: `https://capgo.app${pathname}${search}${hash}`,
      search,
      pathname,
      hash,
      hostname: 'capgo.app',
      protocol: 'https:',
      reload: () => {
        reloads += 1
      },
      replace: (next) => {
        replaces.push(next)
      },
    },
    document,
    sessionStorage,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
    },
  })
  return { document, store, attrs, sessionStore, writtenCookies, reloads, replaces }
}

test('/why/plugins/ without query persists trial_card offer before register', () => {
  const store = new Map()
  const { document } = runAttributionInlineScript('', '/why/plugins/', '', store)
  const stored = deserializeAttribution(store.get('capgo_attribution'))
  expect(stored?.offer).toBe('trial_card')
  expect(stored?.offer_at).toBeTruthy()
  expect(isOfferFresh(stored.offer_at)).toBe(true)
  expect(stored?.first_touch_path).toBe('/why/plugins/')

  withBrowserGlobals('', '/register/', document.cookie, () => {
    expect(getSignupUserMetadataForRegistration().offer).toBe('trial_card')
    expect(getSignupAttributionForEvents().signup_offer).toBe('trial_card')
  })

  const registerHref = appendAttributionToUrl('/register/', stored)
  expect(registerHref).toContain('offer=trial_card')
})

function withBrowserGlobals(search, pathname, cookie, run) {
  const store = new Map()
  const previous = { window: globalThis.window, document: globalThis.document, localStorage: globalThis.localStorage, location: globalThis.location }
  const location = { search, pathname, protocol: 'https:', hostname: 'capgo.app' }
  globalThis.window = { location }
  globalThis.location = location
  globalThis.document = { cookie }
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  }
  try {
    return run()
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  }
}

test('getSignupUserMetadataForRegistration and events include the stored direct offer on /register', () => {
  const cookie = `capgo_attribution=${encodeURIComponent(JSON.stringify({ offer: 'direct', offer_at: RECENT_ISO, utm_source: 'google', first_touch_type: 'other', first_touch_path: '/live-update/' }))}`
  withBrowserGlobals('', '/register/', cookie, () => {
    expect(getSignupUserMetadataForRegistration()).toEqual({
      signup_source: 'google',
      first_touch_type: 'other',
      first_touch_path: '/live-update/',
      utm_source: 'google',
      offer: 'trial_card',
    })
    expect(getSignupAttributionForEvents()).toEqual({
      signup_source: 'google',
      first_touch_type: 'other',
      first_touch_path: '/live-update/',
      signup_offer: 'trial_card',
      first_utm_source: 'google',
    })
  })
})

test('registration metadata reads offer=trial_card or legacy offer=direct straight from the register URL and ignores other values', () => {
  withBrowserGlobals('?offer=trial_card', '/register/', '', () => {
    expect(getSignupUserMetadataForRegistration().offer).toBe('trial_card')
    expect(getSignupAttributionForEvents().signup_offer).toBe('trial_card')
  })
  withBrowserGlobals('?offer=direct', '/register/', '', () => {
    expect(getSignupUserMetadataForRegistration().offer).toBe('trial_card')
    expect(getSignupAttributionForEvents().signup_offer).toBe('trial_card')
  })
  withBrowserGlobals('?offer=trial', '/register/', '', () => {
    expect(getSignupUserMetadataForRegistration().offer).toBeUndefined()
    expect(getSignupAttributionForEvents().signup_offer).toBeUndefined()
  })
})

test('an expired stored offer is not sent at registration', () => {
  const expired = new Date(Date.now() - 181 * DAY_MS).toISOString()
  const cookie = `capgo_attribution=${encodeURIComponent(JSON.stringify({ offer: 'direct', offer_at: expired, utm_source: 'google' }))}`
  withBrowserGlobals('', '/register/', cookie, () => {
    expect(getSignupUserMetadataForRegistration().offer).toBeUndefined()
    expect(getSignupAttributionForEvents().signup_offer).toBeUndefined()
  })
})

test('ad creative and click reference survive first capture, storage, links and registration', () => {
  const oppref = 'opaque-Example_click+/=='
  const search = `?utm_source=chatgpt&utm_medium=paid&utm_campaign=sales&utm_content=security-a&utm_term=capacitor&offer=direct&oppref=${encodeURIComponent(oppref)}`
  // Exercise the real synchronous script too: navigation can beat the bundled script.
  const source = readFileSync(new URL('../src/components/Attribution.astro', import.meta.url), 'utf8')
  const script = source.match(/<script[\s\S]*?>([\s\S]*?)<\/script>/)[1]
  const store = new Map()
  const document = { cookie: '', documentElement: { setAttribute() {} } }
  runInNewContext(script, {
    cookieName: 'capgo_attribution',
    storageKey: 'capgo_attribution',
    maxAge: 180 * 86400,
    offerParam: 'offer',
    directOffer: 'trial_card',
    legacyDirectOffer: 'direct',
    URLSearchParams,
    location: { search, pathname: '/security/', hostname: 'capgo.app', protocol: 'https:' },
    document,
    localStorage: { getItem: (key) => store.get(key), setItem: (key, value) => store.set(key, value) },
  })
  const stored = deserializeAttribution(store.get('capgo_attribution'))
  expect(stored).toMatchObject({ utm_content: 'security-a', utm_term: 'capacitor', oppref, offer: 'trial_card' })
  const linked = new URL(appendAttributionToUrl('https://console.capgo.app/login/', stored))
  expect(linked.searchParams.get('oppref')).toBe(oppref)
  expect(linked.searchParams.get('utm_content')).toBe('security-a')
  expect(appendAttributionToUrl('https://example.com/', stored)).toBe('https://example.com/')
  const later = mergeAttribution(stored, parseAttributionFromSearch('?utm_content=other&oppref=other'))
  expect(later.oppref).toBe(oppref)
  expect(later.utm_content).toBe('security-a')
  withBrowserGlobals('', '/register/', document.cookie, () => {
    expect(getSignupUserMetadataForRegistration()).toMatchObject({ oppref, utm_content: 'security-a', utm_term: 'capacitor' })
    expect(getSignupAttributionForEvents()).toMatchObject({ first_utm_campaign: 'sales', first_utm_content: 'security-a', first_utm_term: 'capacitor' })
    expect(getSignupAttributionForEvents()).not.toHaveProperty('oppref')
  })
  expect(toPostHogAttributionProps(stored)).toMatchObject({ first_utm_content: 'security-a', first_utm_term: 'capacitor' })
  expect(toPostHogAttributionProps(stored)).not.toHaveProperty('oppref')
})

test('ignores oversized or malformed optional click references', () => {
  for (const value of ['', 'x'.repeat(1025), 'bad\nreference', ' spaced ']) {
    expect(parseAttributionFromSearch(`?oppref=${encodeURIComponent(value)}`).oppref).toBeUndefined()
    expect(deserializeAttribution(JSON.stringify({ oppref: value }))).toBeNull()
  }
})

test('isRegistrationLink distinguishes Capgo register links from external or non-register URLs', () => {
  for (const href of ['/register/', '/fr/register', 'https://capgo.app/register/', 'https://www.capgo.app/register/?offer=trial_card']) {
    expect(isRegistrationLink(href)).toBe(true)
  }
  for (const href of ['https://book.capgo.app/register/', 'https://example.com/register/', '/enterprise/', '/register/other/', 'https://console.capgo.app/']) {
    expect(isRegistrationLink(href)).toBe(false)
  }
})

test('signup keeps existing production CTAs unchanged and varies only trial subtitles for paid ads', () => {
  const signupCta = readFileSync(new URL('../src/components/SignupCta.astro', import.meta.url), 'utf8')
  const hero = readFileSync(new URL('../src/components/Hero.astro', import.meta.url), 'utf8')
  const onboarding = readFileSync(new URL('../src/components/AgentOnboardingSection.astro', import.meta.url), 'utf8')
  const plans = readFileSync(new URL('../src/components/pricing/Plans.astro', import.meta.url), 'utf8')
  const calculator = readFileSync(new URL('../src/components/pricing/PricingCalculator.astro', import.meta.url), 'utf8')
  const tools = readFileSync(new URL('../src/components/tools/ToolNativeBuildCta.astro', import.meta.url), 'utf8')
  const directOfferDetails = readFileSync(new URL('../src/components/DirectOfferDetails.astro', import.meta.url), 'utf8')
  const header = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8')
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')

  expect(messages).toContain("hero_cta_try_free: 'Get started for free'")
  expect(messages).toContain("nav_cta_start_free: 'Start for free'")
  expect(messages).toContain("pricing_start_trial_cta: 'Start 14-day free trial'")
  expect(messages).toContain("agent_onboarding_cta: 'Get started with your AI agent'")
  expect(messages).toContain("days_free_trial: '14-day free trial'")
  expect(messages).toContain("credit_card_required: 'Credit card required'")
  expect(messages).toContain("no_credit_card_required: 'No credit card required'")

  // CTA buttons stay identical to non-ad production across both offers
  expect(signupCta).toContain('m.hero_cta_try_free({}, { locale })')
  expect(signupCta).not.toContain('direct_offer_cta_start_shipping')
  expect(signupCta).not.toContain('direct_offer_cta_get_started')
  expect(signupCta).not.toContain('DirectOfferDetails')
  expect(signupCta).toContain('m.credit_card_required({}, { locale })')
  expect(signupCta).toContain('m.no_credit_card_required({}, { locale })')

  expect(hero).toContain('<SignupCta id="hero-signup-cta" hideNote externalNoteId="hero-trial-note" />')
  expect(hero).toContain('id="hero-trial-note"')
  expect(hero).toContain('m.credit_card_required({}, { locale })')
  expect(hero).toContain('m.no_credit_card_required({}, { locale })')

  expect(onboarding).toContain('m.agent_onboarding_cta({}, { locale })')
  expect(onboarding).toContain('<OfferText direct={directNote}>{trialNote}</OfferText>')

  expect(plans).toContain('m.pricing_start_trial_cta({}, { locale: Astro.locals.locale })')
  expect(plans).not.toContain('direct_offer_cta_get_started')
  expect(plans).not.toContain('TrialNote')

  expect(calculator).toContain('m.pricing_start_trial_cta({}, { locale })')
  expect(calculator).not.toContain('direct_offer_cta_get_started')
  expect(calculator).not.toContain('TrialNote')

  expect(tools).toContain('Start building in the cloud')
  expect(tools).toContain('m.credit_card_required({}, { locale })')

  expect(header).not.toContain('isWhyLandingPage')
  expect(header).not.toContain('TrialNote')
  expect(header).toContain('m.nav_cta_start_free({}, { locale })')
  expect(directOfferDetails).toContain('formatStartingMonthlyPrice(getPlans(), locale)')

  // Verify SignupCta register link retains utm_content, oppref, and normalized offer=trial_card through capture + decorateAttributionLinks
  expect(signupCta).toContain("const registerUrl = getRelativeLocaleUrl(locale, 'register')")
  expect(signupCta).toContain('href={isTeam ? inquiryUrl : registerUrl}')

  const heroAnchorAttrs = { href: '/register/', rel: '' }
  const heroAnchor = {
    getAttribute: (name) => (name in heroAnchorAttrs ? heroAnchorAttrs[name] : null),
    setAttribute: (name, value) => {
      heroAnchorAttrs[name] = value
    },
  }
  withBrowserGlobals('?utm_source=google&utm_medium=cpc&utm_campaign=live_updates&utm_content=hero-direct-v2&oppref=click-ref-987&offer=direct', '/', '', () => {
    const prevDoc = globalThis.document
    globalThis.document = {
      cookie: prevDoc.cookie,
      querySelectorAll: (selector) => (selector === 'a[href]' ? [heroAnchor] : []),
    }
    try {
      captureFirstTouchFromLocation()
      decorateAttributionLinks(globalThis.document)
    } finally {
      globalThis.document = prevDoc
    }
  })

  const url = new URL(heroAnchorAttrs.href, 'https://capgo.app/')
  expect(url.pathname).toBe('/register/')
  expect(url.searchParams.get('utm_content')).toBe('hero-direct-v2')
  expect(url.searchParams.get('oppref')).toBe('click-ref-987')
  expect(url.searchParams.get('offer')).toBe('trial_card')
  expect(heroAnchorAttrs.rel).toContain('nofollow')
})

test('ad-only aria-describedby attaches only for paid-ad offers, never for organic visits', () => {
  const makeNode = () => {
    const attrs = { 'data-ad-describedby': 'plan-trial-note-solo' }
    return {
      attrs,
      getAttribute: (name) => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => {
        attrs[name] = value
      },
    }
  }

  // Organic visitor with attribution (ref only, no ad offer): must NOT get aria-describedby pointing at hidden ad note
  const organicNode = makeNode()
  withBrowserGlobals('?ref=blog', '/pricing/', '', () => {
    const prevDoc = globalThis.document
    globalThis.document = {
      cookie: prevDoc.cookie,
      querySelectorAll: (selector) => (selector === '[data-ad-describedby]' ? [organicNode] : []),
    }
    try {
      captureFirstTouchFromLocation()
      decorateAttributionLinks(globalThis.document)
    } finally {
      globalThis.document = prevDoc
    }
  })
  expect(organicNode.attrs['aria-describedby']).toBeUndefined()

  // Paid-ad visitor: gets aria-describedby pointing at the visible ad note
  const adNode = makeNode()
  withBrowserGlobals('?offer=trial_card', '/pricing/', '', () => {
    const prevDoc = globalThis.document
    globalThis.document = {
      cookie: prevDoc.cookie,
      querySelectorAll: (selector) => (selector === '[data-ad-describedby]' ? [adNode] : []),
    }
    try {
      captureFirstTouchFromLocation()
      decorateAttributionLinks(globalThis.document)
    } finally {
      globalThis.document = prevDoc
    }
  })
  expect(adNode.attrs['aria-describedby']).toBe('plan-trial-note-solo')
})

test('plugin count copy uses the registry count', () => {
  const platformOverview = readFileSync(new URL('../src/components/PlatformOverview.astro', import.meta.url), 'utf8')
  const productsMenu = readFileSync(new URL('../src/components/ProductsMegaMenu.astro', import.meta.url), 'utf8')
  const webmcpTools = readFileSync(new URL('../src/webmcp/tools.ts', import.meta.url), 'utf8')
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')

  expect(platformOverview).toContain("import { pluginCountLabel } from '@/config/plugins'")
  expect(platformOverview).toContain('m.platform_plugins_desc({ pluginCountLabel }, { locale })')
  expect(productsMenu).toContain("import { pluginCountLabel } from '@/config/plugins'")
  expect(productsMenu).toContain('m.menu_plugins_tagline({ pluginCountLabel }, { locale })')
  expect(messages).toContain("menu_plugins_tagline: '{pluginCountLabel} open-source native plugins'")
  expect(messages).toContain("platform_plugins_desc: '{pluginCountLabel} open-source Capacitor plugins, maintained by the Capgo team.'")
  for (const source of [messages, platformOverview, productsMenu, webmcpTools]) {
    expect(source).not.toMatch(/\b150\+\s+(?:open-source|plugins)\b/i)
  }
})

test('Attribution inline script reloads once for localStorage-only paid offer including fragment URLs and falls back when storage fails', () => {
  const freshOfferJson = JSON.stringify({ offer: 'trial_card', offer_at: new Date().toISOString(), first_touch_path: '/pricing/', first_touch_type: 'pricing' })

  // 1. trial mode + localStorage-only fresh offer + #calculator fragment (no affiliate param) reloads once without setting capgo_offer_sync=1.
  const store1 = new Map([['capgo_attribution', freshOfferJson]])
  const session1 = new Map()
  const first = runAttributionInlineScript('', '/pricing/', '', store1, { serverOfferMode: 'trial', sessionStore: session1, hash: '#calculator' })
  expect(first.attrs['data-offer']).toBeUndefined()
  expect(first.writtenCookies.some((c) => c.startsWith('capgo_attribution='))).toBe(true)
  expect(first.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=1;'))).toBe(false)
  expect(session1.get('capgo_offer_sync')).toBe(JSON.parse(freshOfferJson).offer_at)
  expect(first.reloads).toBe(1)
  expect(first.replaces).toEqual([])

  // 1b. With an affiliate param, reload sets capgo_offer_sync=1 so Affonso deduplicates the reload.
  const affReload = runAttributionInlineScript('?ref=partner', '/pricing/', '', new Map([['capgo_attribution', freshOfferJson]]), {
    serverOfferMode: 'trial',
    sessionStore: new Map(),
    hash: '#calculator',
  })
  expect(affReload.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=1;'))).toBe(true)
  expect(affReload.reloads).toBe(1)
  expect(affReload.replaces).toEqual([])

  // 2. Subsequent navigation in the same session while server still answers trial does not reload again.
  const second = runAttributionInlineScript('', '/enterprise/', '', store1, { serverOfferMode: 'trial', sessionStore: session1 })
  expect(second.attrs['data-offer']).toBeUndefined()
  expect(second.reloads).toBe(0)
  expect(second.replaces).toEqual([])

  // 3. direct mode clears the session guard and any leftover sync cookie, and sets data-offer="direct".
  const direct = runAttributionInlineScript('', '/pricing/', `${first.document.cookie}; capgo_offer_sync=1`, store1, { serverOfferMode: 'direct', sessionStore: session1 })
  expect(session1.has('capgo_offer_sync')).toBe(false)
  expect(direct.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=;'))).toBe(true)
  expect(direct.attrs['data-offer']).toBe('direct')
  expect(direct.reloads).toBe(0)
  expect(direct.replaces).toEqual([])

  // 4. Throwing sessionStorage with working cookies on affiliate URL sets capgo_offer_sync=1 and falls back to ?offer=trial_card preserving #calculator.
  const blockedSession = runAttributionInlineScript('?ref=partner', '/pricing/', '', new Map([['capgo_attribution', freshOfferJson]]), {
    serverOfferMode: 'trial',
    throwSessionStorage: true,
    hash: '#calculator',
  })
  expect(blockedSession.attrs['data-offer']).toBeUndefined()
  expect(blockedSession.reloads).toBe(0)
  expect(blockedSession.writtenCookies.some((c) => c.startsWith('capgo_offer_sync=1;'))).toBe(true)
  expect(blockedSession.replaces).toEqual(['https://capgo.app/pricing/?ref=partner&offer=trial_card#calculator'])

  // 5. Blocked cookies or throwing document.cookie strip affiliate params and fall back to ?offer=trial_card preserving #calculator.
  const blockedCookies = runAttributionInlineScript('?via=partner', '/pricing/', '', new Map([['capgo_attribution', freshOfferJson]]), {
    serverOfferMode: 'trial',
    allowCookies: false,
    hash: '#calculator',
  })
  expect(blockedCookies.attrs['data-offer']).toBeUndefined()
  expect(blockedCookies.reloads).toBe(0)
  expect(blockedCookies.replaces).toEqual(['https://capgo.app/pricing/?offer=trial_card#calculator'])

  const throwingCookies = runAttributionInlineScript('?via=partner', '/pricing/', '', new Map([['capgo_attribution', freshOfferJson]]), {
    serverOfferMode: 'trial',
    throwCookies: true,
    hash: '#calculator',
  })
  expect(throwingCookies.attrs['data-offer']).toBeUndefined()
  expect(throwingCookies.reloads).toBe(0)
  expect(throwingCookies.replaces).toEqual(['https://capgo.app/pricing/?offer=trial_card#calculator'])

  // 6. Static preview (no data-offer-mode) sets data-offer="direct" without reloading or replacing.
  const staticPreview = runAttributionInlineScript('', '/pricing/', '', new Map([['capgo_attribution', freshOfferJson]]), { serverOfferMode: null })
  expect(staticPreview.attrs['data-offer']).toBe('direct')
  expect(staticPreview.reloads).toBe(0)
  expect(staticPreview.replaces).toEqual([])
})

test('paid landings and link decoration survive throwing document.cookie', () => {
  // 1. Inline Attribution script on /why/plugins/ and ?offer=trial_card survives capgo_cta_excl cookie throw and persists to localStorage.
  const whyStore = new Map()
  const whyResult = runAttributionInlineScript('', '/why/plugins/', '', whyStore, { serverOfferMode: 'direct', throwCookies: true })
  const whyStored = deserializeAttribution(whyStore.get('capgo_attribution'))
  expect(whyResult.attrs['data-offer']).toBe('direct')
  expect(whyStored?.offer).toBe('trial_card')
  expect(isOfferFresh(whyStored?.offer_at)).toBe(true)

  const offerStore = new Map()
  const offerResult = runAttributionInlineScript('?offer=trial_card', '/pricing/', '', offerStore, { serverOfferMode: 'direct', throwCookies: true })
  const offerStored = deserializeAttribution(offerStore.get('capgo_attribution'))
  expect(offerResult.attrs['data-offer']).toBe('direct')
  expect(offerStored?.offer).toBe('trial_card')
  expect(isOfferFresh(offerStored?.offer_at)).toBe(true)

  // 2. Redirected ?offer=trial_card page captures from URL/localStorage and decorates /register/ and [data-ad-describedby] even when document.cookie throws.
  const registerAttrs = { href: '/register/', rel: '' }
  const registerAnchor = {
    getAttribute: (name) => (name in registerAttrs ? registerAttrs[name] : null),
    setAttribute: (name, value) => {
      registerAttrs[name] = value
    },
  }
  const adAttrs = { 'data-ad-describedby': 'plan-trial-note-solo' }
  const adNode = {
    getAttribute: (name) => (name in adAttrs ? adAttrs[name] : null),
    setAttribute: (name, value) => {
      adAttrs[name] = value
    },
  }
  withBrowserGlobals('?offer=trial_card', '/pricing/', '', () => {
    const prevDoc = globalThis.document
    globalThis.document = {
      get cookie() {
        throw new Error('SecurityError')
      },
      set cookie(_value) {
        throw new Error('SecurityError')
      },
      querySelectorAll: (selector) => {
        if (selector === 'a[href]') return [registerAnchor]
        if (selector === '[data-ad-describedby]') return [adNode]
        return []
      },
    }
    try {
      const captured = captureFirstTouchFromLocation()
      expect(captured?.offer).toBe('trial_card')
      decorateAttributionLinks(globalThis.document)
    } finally {
      globalThis.document = prevDoc
    }
  })

  const url = new URL(registerAttrs.href, 'https://capgo.app/')
  expect(url.pathname).toBe('/register/')
  expect(url.searchParams.get('offer')).toBe('trial_card')
  expect(registerAttrs.rel).toContain('nofollow')
  expect(adAttrs['aria-describedby']).toBe('plan-trial-note-solo')
})
