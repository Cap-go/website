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

function runAttributionInlineScript(search, pathname, cookie, store) {
  const source = readFileSync(new URL('../src/components/Attribution.astro', import.meta.url), 'utf8')
  const script = source.match(/<script[\s\S]*?define:vars[\s\S]*?>([\s\S]*?)<\/script>/)[1]
  const document = { cookie: cookie || '', documentElement: { setAttribute() {} } }
  runInNewContext(script, {
    cookieName: 'capgo_attribution',
    storageKey: 'capgo_attribution',
    maxAge: 180 * 86400,
    offerParam: 'offer',
    directOffer: 'trial_card',
    legacyDirectOffer: 'direct',
    URLSearchParams,
    location: { search, pathname, hostname: 'capgo.app', protocol: 'https:' },
    document,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
    },
  })
  return { document, store }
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

test('registration notes stay visible in the calculator footer and contextual blog cards', () => {
  const calculator = readFileSync(new URL('../src/components/pricing/PricingCalculator.astro', import.meta.url), 'utf8')
  expect(calculator.match(/<p data-pricing-calculator-cta-plan[^>]*>\s*<TrialNote \/>\s*<span data-pricing-calculator-enterprise/g)).toHaveLength(2)
  for (const href of ['/register/', '/fr/register', 'https://capgo.app/register/', 'https://www.capgo.app/register/?offer=trial_card']) {
    expect(isRegistrationLink(href)).toBe(true)
  }
  for (const href of ['https://book.capgo.app/register/', 'https://example.com/register/', '/enterprise/', '/register/other/', 'https://console.capgo.app/']) {
    expect(isRegistrationLink(href)).toBe(false)
  }
})

test('signup uses one CTA with offer-specific trial terms and preserves attribution', () => {
  const signupCta = readFileSync(new URL('../src/components/SignupCta.astro', import.meta.url), 'utf8')
  const directOfferDetails = readFileSync(new URL('../src/components/DirectOfferDetails.astro', import.meta.url), 'utf8')
  const header = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8')
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')

  const note = readFileSync(new URL('../src/components/TrialNote.astro', import.meta.url), 'utf8')
  const why = readFileSync(new URL('../src/components/why/WhyLandingLayout.astro', import.meta.url), 'utf8')
  expect(messages).toContain("nav_cta_start_free: 'Start for free'")
  expect(messages).toContain("days_free_trial: '14-day free trial'")
  expect(messages).toContain("credit_card_required: 'Credit card required'")
  expect(messages).toContain("no_credit_card_required: 'No credit card required'")
  expect(signupCta).toContain('m.nav_cta_start_free({}, { locale })')
  expect(signupCta).not.toContain('directOnly')
  expect(signupCta).toContain('<TrialNote />')
  expect(note).toContain('m.days_free_trial')
  expect(note).toContain('<OfferText direct={m.credit_card_required({}, { locale })}>{m.no_credit_card_required({}, { locale })}</OfferText>')
  const tools = readFileSync(new URL('../src/components/tools/ToolNativeBuildCta.astro', import.meta.url), 'utf8')
  expect(tools).toContain('m.nav_cta_start_free({}, { locale })')
  expect(tools).toContain('<TrialNote />')
  const onboarding = readFileSync(new URL('../src/components/AgentOnboardingSection.astro', import.meta.url), 'utf8')
  expect(onboarding).toContain('<SignupCta id="agent-onboarding-signup-cta" />')
  expect(onboarding).not.toContain('no_credit_card_required')
  expect(why).not.toContain('hideNote')
  expect(why).not.toContain('directOnly')
  expect(directOfferDetails).toContain('formatStartingMonthlyPrice(getPlans(), locale)')
  expect(signupCta).not.toContain('DirectOfferDetails')
  expect(signupCta).not.toContain('direct_offer_cta_get_started')
  expect(signupCta).not.toContain('No free trial')
  expect(signupCta).not.toContain('See monthly plans')

  expect(header).not.toContain('isWhyLandingPage')
  expect(header).toContain('m.nav_cta_start_free({}, { locale })')
  const signupLinks = header.match(/<a\s[^>]*href=\{navCtaHref\}[^>]*>[\s\S]*?<\/a>/g) ?? []
  expect(signupLinks).toHaveLength(2)
  for (const link of signupLinks) {
    expect(link).toContain('{navCtaLabel}')
    expect(link).toContain('aria-describedby=')
  }
  expect(header.match(/<TrialNote \/>/g)).toHaveLength(2)
  expect(header).toContain('id="nav-trial-note"')
  expect(header).toContain('id="mobile-nav-trial-note"')
  expect(header).not.toContain('navCtaDirectLabel')
  expect(header).not.toContain('direct_offer_cta_get_started')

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

test('signup buttons reference their visible trial terms when the note sits outside the button group', () => {
  for (const component of ['Hero', 'comparison/ComparisonPage']) {
    const source = readFileSync(new URL(`../src/components/${component}.astro`, import.meta.url), 'utf8')
    const noteId = source.match(/externalNoteId="([^"]+)"/)?.[1]
    expect(noteId).toBeTruthy()
    expect(source).toContain(`<p id="${noteId}"`)
  }
  const plans = readFileSync(new URL('../src/components/pricing/Plans.astro', import.meta.url), 'utf8')
  const signupLinks = plans.match(/<a\s[^>]*data-plan-cta[^>]*>/g) ?? []
  expect(signupLinks).toHaveLength(2)
  for (const link of signupLinks) {
    expect(link).toContain('aria-describedby={`plan-trial-note-${plan.stripe_id}`}')
  }
  expect(plans).toContain('<p id={`plan-trial-note-${plan.stripe_id}`}')
})
