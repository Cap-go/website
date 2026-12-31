import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import {
  buildConsoleRedirectTarget,
  captureModularPricingSelectionFromSearch,
  clearModularPricingLocaleSwitch,
  clearModularPricingSelection,
  decorateConsoleLoginUrl,
  markModularPricingLocaleSwitch,
  resolveModularLocaleSwitchTargetPath,
  toModularSelectionEventProps,
} from '../lib/modularPricing'
import { getPasswordRequirementErrors, getPasswordRuleStatus, isValidEmail } from '../services/registration'

const modularPricingGlobals = {
  buildConsoleRedirectTarget,
  captureModularPricingSelectionFromSearch,
  clearModularPricingLocaleSwitch,
  clearModularPricingSelection,
  decorateConsoleLoginUrl,
  markModularPricingLocaleSwitch,
  resolveModularLocaleSwitchTargetPath,
  toModularSelectionEventProps,
}

const baseRegisterGlobals = {
  ...modularPricingGlobals,
  isValidEmail,
  RegisterApiError: Error,
  getPasswordRequirementErrors: () => [],
  getPasswordRuleStatus: () => ({}),
  formatPasswordRequirementErrors: () => '',
  getSignupUserMetadataForRegistration: () => ({}),
  getSignupAttributionForEvents: () => ({}),
  getRegistrationDevice: () => ({}),
  navigator: { userAgent: 'test', maxTouchPoints: 0 },
  URLSearchParams,
  URL,
  crypto,
  TextEncoder,
  setTimeout: (callback: () => void) => callback(),
}

test('a slow CAPTCHA cannot send an unverified registration request', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const transpiled = new Bun.Transpiler({ loader: 'ts' }).transformSync(source)
  for (const captchaEnabled of [true, false]) {
    let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
    let authCalls = 0
    const toasts: string[] = []
    const button = { disabled: false }
    const windowStub: Record<string, unknown> = { location: { search: '' } }
    const values: Record<string, unknown> = {
      registerForm: { querySelector: () => button, addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
      email: { value: 'test@example.com' },
      password: { value: 'test-password', setAttribute() {}, removeAttribute() {}, focus() {} },
    }
    runInNewContext(transpiled, {
      ...modularPricingGlobals,
      document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => (captchaEnabled ? {} : null) },
      registerUser: async () => {
        authCalls++
        throw new Error('Stop the test before any auth IO')
      },
      RegisterApiError: Error,
      isValidEmail,
      getPasswordRequirementErrors: () => [],
      getPasswordRuleStatus: () => ({}),
      formatPasswordRequirementErrors: () => '',
      getSignupUserMetadataForRegistration: () => ({}),
      getSignupAttributionForEvents: () => ({}),
      getRegistrationDevice: () => ({}),
      Toastify: ({ text }: { text: string }) => ({ showToast: () => toasts.push(text) }),
      window: windowStub,
      navigator: {},
      URLSearchParams,
      setTimeout: (callback: () => void) => callback(),
    })
    await Promise.resolve()
    expect(button.disabled).toBe(false)
    await handler({ preventDefault() {} })
    expect(authCalls).toBe(captchaEnabled ? 0 : 1)
    if (captchaEnabled) expect(toasts).toEqual(['Check “Verify you are human” above, then try again.'])
    else expect(toasts.some((text) => text.includes('Verify you are human'))).toBe(false)
    if (captchaEnabled) {
      expect(button.disabled).toBe(false)
      // Once the token arrives, the same form submits again: the failed wait must not lock it.
      windowStub.turnstile = { getResponse: () => 'token', reset() {} }
      await handler({ preventDefault() {} })
      expect(authCalls).toBe(1)
    }
  }
})

test('a submit before the invisible CAPTCHA finishes waits for its token instead of failing', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const button = { disabled: false }
  const requests: any[] = []
  const toasts: string[] = []
  let polls = 0
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => button, addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
    email: { value: 'signup@example.com' },
    password: { value: 'Password123!', setAttribute() {}, removeAttribute() {}, focus() {} },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => ({}) },
    registerUser: async (request: unknown) => {
      requests.push(request)
      throw new Error('Stop the test before any auth IO')
    },
    RegisterApiError: Error,
    isValidEmail,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    Toastify: ({ text }: { text: string }) => ({ showToast: () => toasts.push(text) }),
    // The widget is not rendered on the first poll (getResponse throws), then hands out its token on the third poll.
    window: {
      location: { search: '' },
      turnstile: {
        getResponse: () => {
          if (polls === 0) throw new Error('widget not rendered')
          return polls >= 3 ? 'late-token' : ''
        },
        reset() {},
      },
    },
    navigator: {},
    URLSearchParams,
    setTimeout: (callback: () => void) => {
      polls++
      callback()
    },
  })
  await handler({ preventDefault() {} })
  expect(requests.map((request) => request.captcha_token)).toEqual(['late-token'])
  expect(toasts.some((text) => text.includes('Verify you are human'))).toBe(false)
})

test('registration without profile names preserves referral attribution and the console handoff', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const button = { disabled: false }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => button, addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
    email: { value: 'signup@example.com' },
    password: { value: 'test-password', setAttribute() {}, removeAttribute() {}, focus() {} },
  }
  const signupRequests: any[] = []
  const captures: any[] = []
  const referrals: any[] = []
  const adsConversions: unknown[] = []
  const windowStub = {
    location: { href: '', search: '?ref=initial-example' },
    posthog: { capture: (event: string, properties?: unknown) => captures.push({ event, properties }) },
    oaiq: (...args: unknown[]) => adsConversions.push(args),
    Affonso: { signup: (properties: unknown) => referrals.push(properties) },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelector: () => null },
    getSignupUserMetadataForRegistration: () => ({
      ref: new URLSearchParams(windowStub.location.search).get('ref'),
      first_touch_type: 'plugin',
      first_touch_path: '/plugins/example/',
      signup_source: 'plugin_example',
      offer: 'direct',
    }),
    getSignupAttributionForEvents: () => ({ signup_source: 'plugin_example', signup_offer: 'direct' }),
    getRegistrationDevice: () => ({ registration_device_type: 'desktop' }),
    registerUser: async (request: unknown) => {
      signupRequests.push(request)
      return { user: { id: 'fake-user-id' }, session: { access_token: 'fake-access', refresh_token: 'fake-refresh' } }
    },
    RegisterApiError: Error,
    isValidEmail,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    window: windowStub,
    navigator: { userAgent: 'test', maxTouchPoints: 0 },
    URLSearchParams,
    URL,
    crypto,
    TextEncoder,
    setTimeout: (callback: () => void) => callback(),
  })
  await Promise.resolve()
  windowStub.location.search = '?ref=readme-example'
  await handler({ preventDefault() {} })
  expect(signupRequests).toEqual([
    {
      email: 'signup@example.com',
      password: 'test-password',
      captcha_token: undefined,
      registration_device_type: 'desktop',
      ref: 'readme-example',
      first_touch_type: 'plugin',
      first_touch_path: '/plugins/example/',
      signup_source: 'plugin_example',
      offer: 'direct',
    },
  ])
  expect(captures.map(({ event }) => event)).toEqual(['website_signup_submit', 'user_signed_up'])
  const sha256Hex = async (value: string) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  }
  const hashedId = await sha256Hex('fake-user-id')
  expect(adsConversions).toEqual([
    ['init', { user: { email_sha256: await sha256Hex('signup@example.com'), external_id_sha256: hashedId } }],
    ['measure', 'registration_completed', { type: 'customer_action' }, { event_id: `registration_${hashedId}` }],
  ])
  expect(captures[1].properties.signup_source).toBe('plugin_example')
  expect(captures[1].properties.signup_offer).toBe('direct')
  // The Capgo API records the Affonso signup; the page no longer calls the pixel.
  expect(referrals).toEqual([])
  const redirect = new URL(windowStub.location.href)
  expect(redirect.origin).toBe('https://console.capgo.app')
  expect(redirect.searchParams.get('access_token')).toBe('fake-access')
  expect(redirect.searchParams.get('refresh_token')).toBe('fake-refresh')
  expect(redirect.searchParams.get('to')).toBe('/app')
})

test('a failed API request restores signup for retry without reporting success', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const button = { disabled: false }
  const captures: string[] = []
  let resets = 0
  let calls = 0
  const windowStub = {
    location: { href: '', search: '' },
    turnstile: { getResponse: () => 'captcha', reset: () => resets++ },
    posthog: { capture: (event: string) => captures.push(event) },
  }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => button, addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
    email: { value: 'signup@example.com' },
    password: { value: 'Password123!', setAttribute() {}, removeAttribute() {}, focus() {} },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelector: () => ({}) },
    registerUser: async () => {
      calls++
      throw new TypeError('Network unavailable')
    },
    RegisterApiError: class extends Error {},
    isValidEmail,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    Toastify: () => ({ showToast() {} }),
    window: windowStub,
    navigator: {},
    URLSearchParams,
  })
  await handler({ preventDefault() {} })
  expect(button.disabled).toBe(false)
  expect(resets).toBe(1)
  expect(windowStub.location.href).toBe('')
  expect(captures).toEqual(['website_signup_submit', 'website_signup_error'])
  await handler({ preventDefault() {} })
  expect(calls).toBe(2)
})

function runRegisterWithApiError(error: unknown) {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const toasts: string[] = []
  const alert = { hidden: true }
  const values: Record<string, unknown> = {
    registerForm: {
      dataset: { networkError: 'Localized network error' },
      querySelector: () => ({ disabled: false }),
      addEventListener: (_name: string, callback: typeof handler) => (handler = callback),
    },
    email: { value: 'signup@example.com' },
    password: { value: 'Password123!', setAttribute() {}, removeAttribute() {}, focus() {} },
    'email-exists-alert': alert,
  }
  class RegisterApiError extends Error {
    constructor(
      message: string,
      readonly code = 'unknown',
    ) {
      super(message)
    }
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelector: () => null },
    registerUser: async () => {
      throw typeof error === 'function' ? error(RegisterApiError) : error
    },
    RegisterApiError,
    isValidEmail,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    Toastify: ({ text }: { text: string }) => ({ showToast: () => toasts.push(text) }),
    window: { location: { href: '', search: '' } },
    navigator: {},
    URLSearchParams,
  })
  return { submit: () => handler({ preventDefault() {} }), toasts, alert }
}

test('an existing account shows the sign-in and reset links instead of an error toast', async () => {
  const run = runRegisterWithApiError((ApiError: any) => new ApiError('User already registered', 'email_exists'))
  await run.submit()
  expect(run.alert.hidden).toBe(false)
  expect(run.toasts).toEqual([])
})

test('a network failure explains what to check instead of a generic error', async () => {
  const run = runRegisterWithApiError(new TypeError('Failed to fetch'))
  await run.submit()
  expect(run.toasts).toEqual(['Localized network error'])
  expect(run.alert.hidden).toBe(true)
})

test('an API password rejection shows the server reason', async () => {
  const run = runRegisterWithApiError((ApiError: any) => new ApiError('This password appeared in a data breach. Choose a different one.', 'weak_password'))
  await run.submit()
  expect(run.toasts).toEqual(['This password appeared in a data breach. Choose a different one.'])
})

test('registration shows only the remaining rules, including after clearing or editing a valid password', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const listeners: Record<string, () => void> = {}
  const list = { hidden: true }
  let invalid = true
  const password = {
    value: '',
    addEventListener: (name: string, callback: () => void) => (listeners[name] = callback),
    setAttribute() {},
    hasAttribute: (name: string) => name === 'aria-invalid' && invalid,
    removeAttribute(name: string) {
      if (name === 'aria-invalid') invalid = false
    },
    focus() {},
  }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    email: { value: '' },
    password,
    'password-requirements': list,
  }
  const items = Object.keys(getPasswordRuleStatus('')).map(passwordRule => ({ dataset: { passwordRule }, hidden: false, classList: { toggle() {} } }))
  const visible = () => items.filter(item => !item.hidden).map(item => item.dataset.passwordRule)
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => items, querySelector: () => null },
    getPasswordRuleStatus,
    isValidEmail,
    getPasswordRequirementErrors,
    formatPasswordRequirementErrors: () => '',
    window: { location: { search: '' } },
    navigator: {},
    URLSearchParams,
  })
  const type = (value: string) => {
    password.value = value
    listeners.input()
  }
  listeners.focus()
  expect(list.hidden).toBe(false)
  expect(visible()).toHaveLength(5)
  type('abc')
  expect(invalid).toBe(true)
  expect(visible()).toEqual(['length', 'uppercase', 'number', 'special'])
  type('Abcdef1')
  expect(visible()).toEqual(['special'])
  expect(invalid).toBe(true)
  // The checklist can be complete while the UTF-8 byte limit still fails.
  type('Abcdef1!' + 'é'.repeat(33))
  expect(list.hidden).toBe(true)
  expect(invalid).toBe(true)
  type('Abcdef1!' + 'é'.repeat(32))
  expect(invalid).toBe(false)
  expect(list.hidden).toBe(true)
  type('Abcdef!')
  expect(list.hidden).toBe(false)
  expect(visible()).toEqual(['number'])
  type('')
  expect(visible()).toHaveLength(5)
})

test('a full-length password that misses a rule shows the rules while typing', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const listeners: Record<string, () => void> = {}
  const list = { hidden: true }
  const password = { value: '', hasAttribute: () => false, removeAttribute() {}, addEventListener: (name: string, callback: () => void) => (listeners[name] = callback) }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    password,
    'password-requirements': list,
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => null },
    getPasswordRuleStatus: (value: string) => ({ length: value.length >= 6, uppercase: /[A-Z]/.test(value) }),
    window: { location: { search: '' } },
    navigator: {},
    URLSearchParams,
  })
  password.value = 'abcdef'
  listeners.input()
  expect(list.hidden).toBe(false)
})

test('a tracker that throws after signup still sends the new account to the console', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const button: Record<string, unknown> = { disabled: false, textContent: 'Create free account', setAttribute() {}, removeAttribute() {} }
  const labels: string[] = []
  const values: Record<string, unknown> = {
    registerForm: {
      querySelector: () => button,
      addEventListener: (_name: string, callback: typeof handler) => (handler = callback),
    },
    registerSubmitting: { textContent: 'Creating your account…' },
    registerRedirecting: { textContent: 'Account created. Opening Capgo…' },
    registerStatus: { textContent: '' },
    email: { value: '  pasted@example.com ', setAttribute() {}, removeAttribute() {}, focus() {} },
    password: { value: 'test-password', setAttribute() {}, removeAttribute() {}, focus() {} },
  }
  const signupRequests: any[] = []
  const windowStub = {
    location: { href: '', search: '' },
    posthog: {
      capture: (event: string) => {
        if (event !== 'user_signed_up') return
        labels.push(String(button.textContent))
        throw new Error('tracker failed')
      },
    },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelector: () => null },
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    registerUser: async (request: unknown) => {
      signupRequests.push(request)
      labels.push(String(button.textContent))
      return { user: { id: 'fake-user-id' }, session: { access_token: 'fake-access', refresh_token: 'fake-refresh' } }
    },
    RegisterApiError: Error,
    isValidEmail,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    window: windowStub,
    navigator: { userAgent: 'test', maxTouchPoints: 0 },
    console: { error() {} },
    URLSearchParams,
    URL,
    crypto,
    TextEncoder,
    setTimeout: (callback: () => void) => callback(),
  })
  await Promise.resolve()
  await handler({ preventDefault() {} })
  expect(signupRequests[0].email).toBe('pasted@example.com')
  // The label shows progress during the request and confirms the account before the redirect.
  expect(labels).toEqual(['Creating your account…', 'Account created. Opening Capgo…'])
  // Screen readers hear the same progress through the live region.
  expect((values.registerStatus as { textContent: string }).textContent).toBe('Account created. Opening Capgo…')
  expect(new URL(windowStub.location.href).origin).toBe('https://console.capgo.app')
})

test('a Turnstile timeout loop is reported once per page, points at the checkbox instead of resetting, and a blocked widget can be retried', () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let onTurnstile: (event: { detail: { kind: string } }) => void = () => {}
  const captures: any[] = []
  let resets = 0
  const status = { textContent: '', dataset: { retrying: 'retrying', blocked: 'blocked' }, classList: { toggle() {} } }
  const retryHidden = new Set<string>(['hidden'])
  let onRetry: () => void = () => {}
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({}), addEventListener() {}, dataset: { captchaRequired: 'tick the box' } },
    'captcha-status': status,
    'captcha-retry': {
      classList: { add: (name: string) => retryHidden.add(name), remove: (name: string) => retryHidden.delete(name) },
      addEventListener: (_name: string, callback: () => void) => (onRetry = callback),
    },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: {
      getElementById: (id: string) => values[id],
      querySelectorAll: () => [],
      addEventListener: (_name: string, callback: typeof onTurnstile) => (onTurnstile = callback),
    },
    getPasswordRuleStatus: () => ({}),
    window: {
      location: { search: '' },
      posthog: { capture: (event: string, properties: any) => captures.push({ event, ...properties }) },
      turnstile: { reset: () => resets++ },
      setTimeout: (callback: () => void) => callback(),
    },
  })
  // Turnstile refreshes the unticked box and fires timeout-callback again on every refresh, and a tab left open
  // gets a fresh token and times out again after every expiry.
  for (let i = 0; i < 50; i++) {
    onTurnstile({ detail: { kind: 'timeout' } })
    onTurnstile({ detail: { kind: 'success' } })
  }
  onTurnstile({ detail: { kind: 'timeout' } })
  expect(captures.map((capture) => capture.code)).toEqual(['turnstile_timeout'])
  expect(resets).toBe(0)
  expect(status.textContent).toBe('tick the box')
  // A real error loop is reported until the visitor is told what to change, then goes quiet.
  for (let i = 0; i < 20; i++) onTurnstile({ detail: { kind: 'error' } })
  expect(captures.filter((capture) => capture.code === 'turnstile_error')).toHaveLength(3)
  expect(status.textContent).toBe('blocked')
  // Blocked: the visitor can retry in place after turning off a blocker, which restarts the quiet retries.
  expect(retryHidden.has('hidden')).toBe(false)
  const resetsBeforeRetry = resets
  onRetry()
  expect(resets).toBe(resetsBeforeRetry + 1)
  expect(retryHidden.has('hidden')).toBe(true)
  expect(status.textContent).toBe('retrying')
  onTurnstile({ detail: { kind: 'error' } })
  expect(status.textContent).toBe('retrying')
  expect(captures.filter((capture) => capture.code === 'turnstile_error')).toHaveLength(4)
})

test('the interactive Turnstile checkbox is highlighted with a hint until it is ticked', () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let onTurnstile: (event: { detail: { kind: string } }) => void = () => {}
  const status = { textContent: '', dataset: {}, classList: { toggle() {} } }
  const attributes = new Set<string>()
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({}), addEventListener() {}, dataset: { captchaRequired: 'tick the box' } },
    'captcha-status': status,
    'captcha-box': { toggleAttribute: (name: string, on: boolean) => (on ? attributes.add(name) : attributes.delete(name)) },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: {
      getElementById: (id: string) => values[id],
      querySelectorAll: () => [],
      addEventListener: (_name: string, callback: typeof onTurnstile) => (onTurnstile = callback),
    },
    getPasswordRuleStatus: () => ({}),
    window: { location: { search: '' } },
  })
  onTurnstile({ detail: { kind: 'beforeinteractive' } })
  expect(attributes.has('data-interactive')).toBe(true)
  expect(status.textContent).toBe('tick the box')
  onTurnstile({ detail: { kind: 'success' } })
  expect(attributes.has('data-interactive')).toBe(false)
  expect(status.textContent).toBe('')
})

async function submitWithDatafast(cookie: string, apiTracked: boolean) {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const button = { disabled: false }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => button, addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
    email: { value: 'signup@example.com' },
    password: { value: 'test-password', setAttribute() {}, removeAttribute() {}, focus() {} },
  }
  const signupRequests: any[] = []
  const datafastEvents: unknown[] = []
  const windowStub = { location: { href: '', search: '' }, datafast: (...args: unknown[]) => datafastEvents.push(args) }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { cookie, getElementById: (id: string) => values[id], querySelector: () => null },
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    registerUser: async (request: unknown) => {
      signupRequests.push(request)
      return { user: { id: 'fake-user-id' }, session: { access_token: 'a', refresh_token: 'r' }, ...(apiTracked ? { datafast_signup_tracked: true } : {}) }
    },
    RegisterApiError: Error,
    isValidEmail,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    window: windowStub,
    navigator: { userAgent: 'test', maxTouchPoints: 0 },
    URLSearchParams,
    URL,
    crypto,
    TextEncoder,
    setTimeout: (callback: () => void) => callback(),
  })
  await handler({ preventDefault() {} })
  return { signupRequests, datafastEvents }
}

test('the API records the DataFast signup from the visitor cookie, and the page does not send it twice', async () => {
  const { signupRequests, datafastEvents } = await submitWithDatafast('theme=dark; datafast_visitor_id=a3ab2331-989f-4cfa-91c6-2461c9e3c6bd; other=1', true)
  expect(signupRequests[0].datafast_visitor_id).toBe('a3ab2331-989f-4cfa-91c6-2461c9e3c6bd')
  expect(datafastEvents).toEqual([])
})

test('the page sends the DataFast signup itself when the API could not', async () => {
  const { signupRequests, datafastEvents } = await submitWithDatafast('', false)
  expect(signupRequests[0]).not.toHaveProperty('datafast_visitor_id')
  expect(datafastEvents).toEqual([['signup', { email: 'signup@example.com' }]])
})

test('a cookie value that cannot be decoded is left out and never blocks the signup', async () => {
  const { signupRequests, datafastEvents } = await submitWithDatafast('datafast_visitor_id=%E0%A4%A', false)
  expect(signupRequests).toHaveLength(1)
  expect(signupRequests[0]).not.toHaveProperty('datafast_visitor_id')
  expect(datafastEvents).toEqual([['signup', { email: 'signup@example.com' }]])
})

test('an API without the tracked flag still gets the browser event even when the cookie was sent', async () => {
  const { signupRequests, datafastEvents } = await submitWithDatafast('datafast_visitor_id=a3ab2331-989f-4cfa-91c6-2461c9e3c6bd', false)
  expect(signupRequests[0].datafast_visitor_id).toBe('a3ab2331-989f-4cfa-91c6-2461c9e3c6bd')
  expect(datafastEvents).toEqual([['signup', { email: 'signup@example.com' }]])
})

test('re-submitting the same weak password flags the missing rules and reports it once', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const captures: string[] = []
  const classes = new Map<string, boolean>()
  const rule = { dataset: { passwordRule: 'special' }, classList: { toggle: (name: string, on: boolean) => classes.set(name, on) } }
  const passwordListeners: Record<string, () => void> = {}
  const password = { value: 'Abcdef1', addEventListener: (name: string, callback: () => void) => (passwordListeners[name] = callback), setAttribute() {}, hasAttribute: () => false, removeAttribute() {}, focus() {} }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
    email: { value: 'signup@example.com', setAttribute() {}, removeAttribute() {}, focus() {} },
    password,
    'password-requirements': { hidden: true },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    ...modularPricingGlobals,
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [rule], querySelector: () => null },
    isValidEmail,
    getPasswordRuleStatus: (value: string) => ({ special: /[!@#]/.test(value) }),
    getPasswordRequirementErrors: (value: string) => (/[!@#]/.test(value) ? [] : ['one special character']),
    formatPasswordRequirementErrors: () => '',
    window: { location: { search: '' }, posthog: { capture: (_event: string, props?: { code: string }) => props && captures.push(props.code) } },
    navigator: {},
    URLSearchParams,
  })
  await handler({ preventDefault() {} })
  await handler({ preventDefault() {} })
  await handler({ preventDefault() {} })
  expect(captures.filter((code) => code === 'weak_password')).toEqual(['weak_password'])
  expect(classes.get('is-missing')).toBe(true)
  password.value = 'Abcdef2'
  await handler({ preventDefault() {} })
  expect(captures.filter((code) => code === 'weak_password').length).toBe(2)
  // Going back to an already reported weak password does not report it again.
  password.value = 'Abcdef1'
  await handler({ preventDefault() {} })
  expect(captures.filter((code) => code === 'weak_password').length).toBe(2)
  // Fixing the password turns the flagged rule back to green.
  password.value = 'Abcdef1!'
  passwordListeners.input()
  expect(classes.get('is-missing')).toBe(false)
})

function createModularRegisterHarness(defaults?: { email?: string; attribution?: Record<string, unknown> }) {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const transpiled = new Bun.Transpiler({ loader: 'ts' }).transformSync(source)
  const sessionMap = new Map<string, string>()
  const sessionStorageStub = {
    getItem: (key: string) => sessionMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      sessionMap.set(key, value)
    },
    removeItem: (key: string) => {
      sessionMap.delete(key)
    },
  }
  let cookieJar = ''

  return async function runRegisterPage(
    search: string,
    options?: {
      clearSession?: boolean
      submit?: boolean
      referrer?: string
      pathname?: string
      navigationType?: 'navigate' | 'reload' | 'back_forward' | 'prerender'
      disabled?: boolean
      cookie?: string
      interruptRedirect?: boolean
    },
  ) {
    if (options?.clearSession) sessionMap.clear()
    if (options?.cookie) cookieJar = options.cookie
    let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
    const clickListeners: Array<(event: Record<string, unknown>) => void> = []
    const values: Record<string, unknown> = {
      registerForm: { querySelector: () => ({ disabled: false }), addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
      email: { value: defaults?.email ?? 'modular@example.com', setAttribute() {}, removeAttribute() {}, focus() {} },
      password: { value: 'Password123!', setAttribute() {}, removeAttribute() {}, focus() {} },
    }
    const loginLink = {
      href: 'https://console.capgo.app/login/',
      getAttribute(name: string) {
        return name === 'href' ? this.href : null
      },
      setAttribute(name: string, value: string) {
        if (name === 'href') this.href = value
      },
    }
    const captures: Array<{ event: string; properties?: Record<string, unknown> }> = []
    const datafastEvents: unknown[] = []
    const interrupted = Promise.withResolvers<void>()
    const windowStub = {
      location: { href: '', origin: 'https://capgo.app', hostname: 'capgo.app', pathname: options?.pathname ?? '/register/', protocol: 'https:', search },
      sessionStorage: sessionStorageStub,
      performance: options?.navigationType
        ? { getEntriesByType: (type: string) => (type === 'navigation' ? [{ type: options.navigationType }] : []) }
        : { getEntriesByType: (type: string) => (type === 'navigation' ? [{ type: 'navigate' }] : []) },
      posthog: { capture: (event: string, properties?: Record<string, unknown>) => captures.push({ event, properties }) },
      datafast: (...args: unknown[]) => datafastEvents.push(args),
    }
    const documentStub = {
      get cookie() {
        return cookieJar
      },
      set cookie(value: string) {
        cookieJar = value.split(';')[0]
      },
      getElementById: (id: string) => values[id],
      referrer: options?.referrer ?? '',
      addEventListener: (name: string, callback: (event: Record<string, unknown>) => void) => {
        if (name === 'click') clickListeners.push(callback)
      },
      querySelector: (selector: string) =>
        options?.disabled && selector === 'meta[name="capgo-pricing-exp-status"]' ? { getAttribute: () => 'disabled' } : null,
      querySelectorAll: (selector: string) => (selector === 'a[href^="https://console.capgo.app/login"]' ? [loginLink] : []),
    }
    runInNewContext(transpiled, {
      ...baseRegisterGlobals,
      document: documentStub,
      getSignupAttributionForEvents: () => defaults?.attribution ?? { signup_source: 'pricing' },
      registerUser: async () => ({
        user: { id: 'modular-user-id' },
        session: { access_token: 'tok-access', refresh_token: 'tok-refresh' },
      }),
      window: windowStub,
      ...(options?.interruptRedirect ? { setTimeout: () => interrupted.resolve() } : {}),
    })
    const clickLink = (href: string, clickOptions?: { button?: number; metaKey?: boolean; target?: string; download?: boolean; defaultPrevented?: boolean }) => {
      const anchor = {
        getAttribute: (name: string) => (name === 'href' ? href : name === 'target' ? (clickOptions?.target ?? null) : null),
        hasAttribute: (name: string) => name === 'download' && Boolean(clickOptions?.download),
      }
      const event = {
        button: clickOptions?.button ?? 0,
        metaKey: Boolean(clickOptions?.metaKey),
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        defaultPrevented: Boolean(clickOptions?.defaultPrevented),
        target: { closest: (sel: string) => (sel === 'a[href]' ? anchor : null) },
      }
      for (const listener of clickListeners) listener(event)
    }
    if (options?.submit !== false) {
      await Promise.race([handler({ preventDefault() {} }), interrupted.promise])
    }
    return { captures, datafastEvents, redirectHref: windowStub.location.href, decoratedLoginHref: loginLink.href, clickLink }
  }
}

test('preserves sanitized modular pricing selection through reloads and OAuth links, then clears it after successful signup', async () => {
  const runRegisterPage = createModularRegisterHarness()
  const expectedTo = '/app?pricing_exp=modular_pricing&scale=growth&addons=custom_domain%2Csso_rbac_audit&interval=yearly'

  // Visit 1: arrive from modular builder CTA with mixed valid/invalid addons (before submitting)
  const arrived = await runRegisterPage('?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit,invalid_addon,custom_domain&interval=yearly', {
    submit: false,
  })
  expect(new URL(arrived.decoratedLoginHref).searchParams.get('to')).toBe(expectedTo)

  // Visit 2: locale switch from /register/ without query params before signup, restores from sessionStorage
  const reloaded = await runRegisterPage('', { submit: false, referrer: 'https://capgo.app/register/' })
  expect(new URL(reloaded.decoratedLoginHref).searchParams.get('to')).toBe(expectedTo)

  // Visit 3: back from the console sign-in / OAuth screens without sessionStorage, restores from cookie and submits signup
  const submitted = await runRegisterPage('', { clearSession: true, referrer: 'https://console.capgo.app/' })
  expect(new URL(submitted.decoratedLoginHref).searchParams.get('to')).toBe(expectedTo)
  expect(new URL(submitted.redirectHref).searchParams.get('to')).toBe(expectedTo)
  expect(submitted.captures[1]).toEqual({
    event: 'user_signed_up',
    properties: {
      signup_confirmation: 'client',
      email: 'modular@example.com',
      signup_source: 'pricing',
      pricing_exp: 'modular_pricing',
      pricing_scale: 'growth',
      pricing_addons: 'custom_domain,sso_rbac_audit',
      pricing_interval: 'yearly',
    },
  })
  expect(submitted.datafastEvents).toEqual([
    [
      'signup',
      {
        email: 'modular@example.com',
        pricing_exp: 'modular_pricing',
        pricing_scale: 'growth',
        pricing_addons: 'custom_domain,sso_rbac_audit',
        pricing_interval: 'yearly',
      },
    ],
  ])

  // Visit 4: a subsequent plain /register/ signup within 24h must NOT inherit the old selection
  const subsequent = await runRegisterPage('', { referrer: 'https://capgo.app/register/' })
  expect(new URL(subsequent.decoratedLoginHref).searchParams.get('to')).toBeNull()
  expect(new URL(subsequent.redirectHref).searchParams.get('to')).toBe('/app')
  expect(subsequent.captures[1].properties).toEqual({
    signup_confirmation: 'client',
    email: 'modular@example.com',
    signup_source: 'pricing',
  })
  expect(subsequent.datafastEvents).toEqual([['signup', { email: 'modular@example.com' }]])
})

test('ignores invalid modular pricing parameters and keeps default console redirect clean', async () => {
  const runRegisterPage = createModularRegisterHarness({ email: 'clean@example.com', attribution: {} })
  const result = await runRegisterPage('?pricing_exp=evil&scale=hacked&addons=nope&interval=weekly')
  expect(new URL(result.redirectHref).searchParams.get('to')).toBe('/app')
  expect(result.captures[1].properties).toEqual({
    signup_confirmation: 'client',
    email: 'clean@example.com',
  })
})

const MODULAR_SEARCH = '?pricing_exp=modular_pricing&scale=growth&addons=custom_domain&interval=yearly'

function expectPlainSignup(page: Awaited<ReturnType<ReturnType<typeof createModularRegisterHarness>>>) {
  expect(page.decoratedLoginHref).toBe('https://console.capgo.app/login/')
  expect(new URL(page.redirectHref).searchParams.get('to')).toBe('/app')
  expect(page.captures.find(({ event }) => event === 'user_signed_up')?.properties).toEqual({
    signup_confirmation: 'client',
    email: 'modular@example.com',
    signup_source: 'pricing',
  })
  expect(page.datafastEvents).toEqual([['signup', { email: 'modular@example.com' }]])
}

test('an abandoned modular selection does not reach a later signup that starts elsewhere', async () => {
  for (const referrer of ['', 'https://capgo.app/', 'https://capgo.app/blog/some-post/', 'https://www.google.com/', 'https://capgo.app/fr/pricing/']) {
    const runRegisterPage = createModularRegisterHarness()
    await runRegisterPage(MODULAR_SEARCH, { submit: false, referrer: 'https://capgo.app/pricing/' })
    expectPlainSignup(await runRegisterPage('', { referrer }))
  }
})

test('a reload while the signup waits to redirect keeps the selection on the sign-in link', async () => {
  for (const [referrer, navigationType] of [
    ['https://capgo.app/register/', 'reload'],
    ['https://capgo.app/', 'reload'],
  ] as const) {
    const runRegisterPage = createModularRegisterHarness()
    await runRegisterPage(MODULAR_SEARCH, { submit: false, referrer: 'https://capgo.app/' })
    const interrupted = await runRegisterPage('', { referrer, navigationType, interruptRedirect: true })
    expect(interrupted.captures.at(-1)?.event).toBe('user_signed_up')
    expect(interrupted.redirectHref).toBe('')
    const reloaded = await runRegisterPage('', { submit: false, referrer, navigationType })
    expect(new URL(reloaded.decoratedLoginHref).searchParams.get('to')).toBe(
      '/app?pricing_exp=modular_pricing&scale=growth&addons=custom_domain&interval=yearly',
    )
  }
})

test('an unrelated register visit also drops the selection for the pages after it', async () => {
  const runRegisterPage = createModularRegisterHarness()
  await runRegisterPage(MODULAR_SEARCH, { submit: false })
  await runRegisterPage('', { submit: false, referrer: 'https://capgo.app/' })
  expectPlainSignup(await runRegisterPage('', { referrer: 'https://capgo.app/register/' }))
})

test('the kill switch marker on /register/ stops tracking and forwarding direct and stored modular selections', async () => {
  const direct = createModularRegisterHarness()
  expectPlainSignup(await direct(MODULAR_SEARCH, { disabled: true }))

  const stored = createModularRegisterHarness()
  await stored(MODULAR_SEARCH, { submit: false })
  expectPlainSignup(await stored('', { disabled: true, referrer: 'https://capgo.app/register/' }))
})

test('returning from the console restores the selection of this tab, not the one another tab saved later', async () => {
  const runRegisterPage = createModularRegisterHarness()
  await runRegisterPage(MODULAR_SEARCH, { submit: false })
  const otherTab = encodeURIComponent('{"pricing_exp":"modular_pricing","scale":"hyper","addons":[]}')
  const back = await runRegisterPage('', { submit: false, cookie: `capgo_modular_pricing_selection=${otherTab}`, referrer: 'https://console.capgo.app/' })
  expect(new URL(back.decoratedLoginHref).searchParams.get('to')).toContain('scale=growth')
})

test('switching registration language preserves modular pricing selection under Referrer-Policy: strict-origin', async () => {
  const runRegisterPage = createModularRegisterHarness()
  const expectedTo = '/app?pricing_exp=modular_pricing&scale=growth&addons=custom_domain&interval=yearly'

  // Arrive on /register/ with builder params, then click the French language switcher link.
  const englishPage = await runRegisterPage(MODULAR_SEARCH, { submit: false, pathname: '/register/', referrer: 'https://capgo.app/' })
  englishPage.clickLink('/fr/register/')

  // Navigate to /fr/register/ with stripped query params and origin-only referrer ("https://capgo.app/").
  const frenchPage = await runRegisterPage('', { submit: false, pathname: '/fr/register/', referrer: 'https://capgo.app/' })
  expect(new URL(frenchPage.decoratedLoginHref).searchParams.get('to')).toBe(expectedTo)

  // Chained locale switch (/fr/register/ -> /de/register/) also preserves selection through signup.
  frenchPage.clickLink('/de/register/')
  const germanSubmit = await runRegisterPage('', { pathname: '/de/register/', referrer: 'https://capgo.app/' })
  expect(new URL(germanSubmit.redirectHref).searchParams.get('to')).toBe(expectedTo)
  expect(germanSubmit.captures.find(({ event }) => event === 'user_signed_up')?.properties).toMatchObject({
    pricing_exp: 'modular_pricing',
    pricing_scale: 'growth',
    pricing_addons: 'custom_domain',
    pricing_interval: 'yearly',
  })

  // Modified / new-tab clicks on a language link must NOT arm the same-tab continuation handoff.
  const freshRun = createModularRegisterHarness()
  const page = await freshRun(MODULAR_SEARCH, { submit: false, pathname: '/register/' })
  page.clickLink('/fr/register/', { metaKey: true })
  page.clickLink('/fr/register/', { target: '_blank' })
  expectPlainSignup(await freshRun('', { pathname: '/fr/register/', referrer: 'https://capgo.app/' }))
})

test('reloading or returning via history to a localized registration page preserves selection under strict-origin', async () => {
  const runRegisterPage = createModularRegisterHarness()
  const search = '?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit&interval=monthly'
  const expectedTo = '/app?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit&interval=monthly'

  // Arrive on /register/ with builder params, then switch language to /fr/register/.
  const englishPage = await runRegisterPage(search, { submit: false, pathname: '/register/', referrer: 'https://capgo.app/' })
  englishPage.clickLink('/fr/register/')

  // First load of /fr/register/ under strict-origin (origin-only referrer) consumes one-shot handoff.
  const frenchInitial = await runRegisterPage('', { submit: false, pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'navigate' })
  expect(new URL(frenchInitial.decoratedLoginHref).searchParams.get('to')).toBe(expectedTo)

  // Reload /fr/register/ twice with origin-only referrer -> selection stays intact on sign-in link.
  const frenchReload1 = await runRegisterPage('', { submit: false, pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'reload' })
  expect(new URL(frenchReload1.decoratedLoginHref).searchParams.get('to')).toBe(expectedTo)

  // Back/forward return to /fr/register/ with origin-only referrer also preserves selection through signup.
  const frenchSubmitted = await runRegisterPage('', { pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'back_forward' })
  expect(new URL(frenchSubmitted.redirectHref).searchParams.get('to')).toBe(expectedTo)
  expect(frenchSubmitted.captures.find(({ event }) => event === 'user_signed_up')?.properties).toEqual({
    signup_confirmation: 'client',
    email: 'modular@example.com',
    signup_source: 'pricing',
    pricing_exp: 'modular_pricing',
    pricing_scale: 'growth',
    pricing_addons: 'sso_rbac_audit',
    pricing_interval: 'monthly',
  })
  expect(frenchSubmitted.datafastEvents).toEqual([
    [
      'signup',
      {
        email: 'modular@example.com',
        pricing_exp: 'modular_pricing',
        pricing_scale: 'growth',
        pricing_addons: 'sso_rbac_audit',
        pricing_interval: 'monthly',
      },
    ],
  ])

  // Reloading after signup completed must NOT resurrect the cleared selection.
  expectPlainSignup(await runRegisterPage('', { pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'reload' }))

  // An unrelated navigate arrival on /fr/register/ clears selection so even a subsequent reload stays plain.
  const unrelatedRun = createModularRegisterHarness()
  const start = await unrelatedRun(search, { submit: false, pathname: '/register/', referrer: 'https://capgo.app/' })
  start.clickLink('/fr/register/')
  await unrelatedRun('', { submit: false, pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'navigate' })
  await unrelatedRun('', { submit: false, pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'navigate' })
  expectPlainSignup(await unrelatedRun('', { pathname: '/fr/register/', referrer: 'https://capgo.app/', navigationType: 'reload' }))
})
