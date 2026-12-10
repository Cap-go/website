import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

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
      document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => (captchaEnabled ? {} : null) },
      registerUser: async () => {
        authCalls++
        throw new Error('Stop the test before any auth IO')
      },
      RegisterApiError: Error,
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
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => ({}) },
    registerUser: async (request: unknown) => {
      requests.push(request)
      throw new Error('Stop the test before any auth IO')
    },
    RegisterApiError: Error,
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
    document: { getElementById: (id: string) => values[id], querySelector: () => ({}) },
    registerUser: async () => {
      calls++
      throw new TypeError('Network unavailable')
    },
    RegisterApiError: class extends Error {},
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
    document: { getElementById: (id: string) => values[id], querySelector: () => null },
    registerUser: async () => {
      throw typeof error === 'function' ? error(RegisterApiError) : error
    },
    RegisterApiError,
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

test('the password rules stay hidden until the password is wrong', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const listeners: Record<string, () => void> = {}
  const list = { hidden: true }
  const password = {
    value: '',
    addEventListener: (name: string, callback: () => void) => (listeners[name] = callback),
    setAttribute() {},
    removeAttribute() {},
    focus() {},
  }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    email: { value: '' },
    password,
    'password-requirements': list,
  }
  const rules = (value: string) => ({
    length: value.length >= 6,
    lowercase: /[a-z]/.test(value),
    uppercase: /[A-Z]/.test(value),
    number: /\d/.test(value),
    special: /[!@#]/.test(value),
  })
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => null },
    getPasswordRuleStatus: rules,
    getPasswordRequirementErrors: () => [],
    formatPasswordRequirementErrors: () => '',
    window: { location: { search: '' } },
    navigator: {},
    URLSearchParams,
  })
  const type = (value: string) => {
    password.value = value
    listeners.input()
  }
  type('abc')
  expect(list.hidden).toBe(true)
  listeners.blur()
  expect(list.hidden).toBe(false)
  type('Abcdef1!')
  expect(list.hidden).toBe(true)
})

test('a full-length password that misses a rule shows the rules while typing', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const listeners: Record<string, () => void> = {}
  const list = { hidden: true }
  const password = { value: '', addEventListener: (name: string, callback: () => void) => (listeners[name] = callback) }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    password,
    'password-requirements': list,
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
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

test('register treatment prefills email/plan context and generates a visible compliant strong password', () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let generateClick: (() => void) | undefined
  let passwordFocus: (() => void) | undefined
  let focused = false
  const captures: string[] = []
  const passwordEl = {
    value: '',
    type: 'password',
    addEventListener: (name: string, fn: () => void) => {
      if (name === 'focus') passwordFocus = fn
    },
    removeAttribute() {},
    setAttribute() {},
    focus: () => {
      focused = true
      passwordFocus?.()
    },
  }
  const emailEl = { value: '' }
  const generateBtn = {
    hidden: true,
    addEventListener: (name: string, fn: () => void) => {
      if (name === 'click') generateClick = fn
    },
  }
  const generatedHint = { hidden: true }
  const passwordRequirements = { hidden: true }
  const selectedPlanPill = { hidden: true, textContent: '' }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    email: emailEl,
    password: passwordEl,
    'password-generate-btn': generateBtn,
    'password-generated-hint': generatedHint,
    'password-requirements': passwordRequirements,
    'register-selected-plan-pill': selectedPlanPill,
    registerSelectedPlanTemplate: { textContent: 'Sélectionné : __PLAN__ (__BILLING__) · 0 $ dû aujourd’hui' },
    registerBillingYearly: { textContent: 'annuel' },
    registerBillingMonthly: { textContent: 'mensuel' },
  }
  const sessionStore = new Map<string, string>([
    ['capgo_prefill_email', 'hero-dev@example.com'],
    ['capgo_selected_plan', JSON.stringify({ plan: 'Solo', billing: 'yearly' })],
  ])
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => null },
    exposeConversionExperiment: () => 'treatment',
    REG_EXP_PASSWORD_ASSIST: 'reg_password_instant_assist',
    PREFILL_EMAIL_SESSION_KEY: 'capgo_prefill_email',
    SELECTED_PLAN_SESSION_KEY: 'capgo_selected_plan',
    generateCompliantStrongPassword: () => 'Abcdef123456!@#$',
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: (val: string) => ({
      length: val.length >= 6,
      lowercase: /[a-z]/.test(val),
      uppercase: /[A-Z]/.test(val),
      number: /\d/.test(val),
      special: /[!@#$]/.test(val),
    }),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    registerUser: async () => ({}),
    RegisterApiError: Error,
    window: {
      location: { search: '' },
      sessionStorage: {
        getItem: (k: string) => sessionStore.get(k) ?? null,
        removeItem: (k: string) => sessionStore.delete(k),
      },
      posthog: { capture: (ev: string) => captures.push(ev) },
    },
    navigator: {},
    URLSearchParams,
    setTimeout: (cb: () => void) => cb(),
  })

  expect(emailEl.value).toBe('hero-dev@example.com')
  expect(focused).toBe(true)
  expect(passwordRequirements.hidden).toBe(false)
  expect(selectedPlanPill.hidden).toBe(false)
  expect(selectedPlanPill.textContent).toBe('Sélectionné : Solo (annuel) · 0 $ dû aujourd’hui')
  expect(generateBtn.hidden).toBe(false)

  generateClick?.()
  expect(passwordEl.value).toBe('Abcdef123456!@#$')
  expect(passwordEl.type).toBe('text')
  expect(generatedHint.hidden).toBe(false)
  expect(passwordRequirements.hidden).toBe(true)
  expect(captures).toContain('website_signup_password_generated')
})

test('register suppresses selected-plan trial badge for direct-offer visitors', () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const selectedPlanPill = { hidden: true, textContent: '', dataset: { template: 'Selected: __PLAN__ (__BILLING__) · $0 due today' } }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    email: { value: '' },
    password: { value: '', type: 'password', addEventListener() {}, removeAttribute() {}, setAttribute() {}, focus() {} },
    'register-selected-plan-pill': selectedPlanPill,
  }
  const sessionStore = new Map<string, string>([['capgo_selected_plan', JSON.stringify({ plan: 'Solo', billing: 'yearly' })]])
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => null },
    exposeConversionExperiment: () => 'treatment',
    REG_EXP_PASSWORD_ASSIST: 'reg_password_instant_assist',
    PREFILL_EMAIL_SESSION_KEY: 'capgo_prefill_email',
    SELECTED_PLAN_SESSION_KEY: 'capgo_selected_plan',
    generateCompliantStrongPassword: () => 'Abcdef123456!@#$',
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({ length: false, lowercase: false, uppercase: false, number: false, special: false }),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({ offer: 'direct' }),
    getRegistrationDevice: () => ({}),
    registerUser: async () => ({}),
    RegisterApiError: Error,
    window: {
      location: { search: '' },
      sessionStorage: {
        getItem: (k: string) => sessionStore.get(k) ?? null,
        removeItem: (k: string) => sessionStore.delete(k),
      },
    },
    navigator: {},
    URLSearchParams,
    setTimeout: (cb: () => void) => cb(),
  })

  expect(selectedPlanPill.hidden).toBe(true)
  expect(selectedPlanPill.textContent).toBe('')
  expect(sessionStore.has('capgo_selected_plan')).toBe(false)
})

test('a Turnstile timeout loop is reported once and points at the checkbox instead of resetting', () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let onTurnstile: (event: { detail: { kind: string } }) => void = () => {}
  const captures: any[] = []
  let resets = 0
  const status = { textContent: '', dataset: { retrying: 'retrying', blocked: 'blocked' }, classList: { toggle() {} } }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({}), addEventListener() {}, dataset: { captchaRequired: 'tick the box' } },
    'captcha-status': status,
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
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
  // Turnstile refreshes the unticked box and fires timeout-callback again on every refresh.
  for (let i = 0; i < 50; i++) onTurnstile({ detail: { kind: 'timeout' } })
  expect(captures.map((capture) => capture.code)).toEqual(['turnstile_timeout'])
  expect(resets).toBe(0)
  expect(status.textContent).toBe('tick the box')
  // A real error loop is reported until the visitor is told what to change, then goes quiet.
  for (let i = 0; i < 20; i++) onTurnstile({ detail: { kind: 'error' } })
  expect(captures.filter((capture) => capture.code === 'turnstile_error')).toHaveLength(3)
  expect(status.textContent).toBe('blocked')
})

test('leaving password mode resets value, masking, eye toggle, generated hint, and rules while keeping controls usable', () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  const passwordListeners: Record<string, () => void> = {}
  let generateClick: (() => void) | undefined
  let toggleClick: (() => void) | undefined
  const passwordAttrs = new Map<string, string>([['aria-invalid', 'true']])
  const toggleAttrs = new Map<string, string>([
    ['aria-pressed', 'false'],
    ['aria-label', 'Show password'],
  ])
  const makeClassList = (initial: string[] = []) => {
    const classes = new Set(initial)
    return {
      has: (name: string) => classes.has(name),
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
      toggle: (name: string, force?: boolean) => {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name)
          else classes.add(name)
        } else if (force) {
          classes.add(name)
        } else {
          classes.delete(name)
        }
      },
    }
  }
  const eyeOpen = { classList: makeClassList() }
  const eyeClosed = { classList: makeClassList(['hidden']) }
  const passwordEl = {
    value: '',
    type: 'password',
    addEventListener: (name: string, fn: () => void) => (passwordListeners[name] = fn),
    setAttribute: (name: string, value: string) => passwordAttrs.set(name, value),
    removeAttribute: (name: string) => passwordAttrs.delete(name),
    focus() {},
  }
  const passwordToggle = {
    dataset: { labelShow: 'Show password', labelHide: 'Hide password' },
    setAttribute: (name: string, value: string) => toggleAttrs.set(name, value),
    querySelector: (selector: string) => (selector === '[data-eye-open]' ? eyeOpen : selector === '[data-eye-closed]' ? eyeClosed : null),
    addEventListener: (name: string, fn: () => void) => {
      if (name === 'click') toggleClick = fn
    },
  }
  const generateBtn = {
    hidden: true,
    addEventListener: (name: string, fn: () => void) => {
      if (name === 'click') generateClick = fn
    },
  }
  const generatedHint = { hidden: true }
  const passwordRequirements = { hidden: true }
  const ruleItem = { dataset: { passwordRule: 'length' }, classList: makeClassList() }
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener() {} },
    email: { value: '' },
    password: passwordEl,
    'password-toggle': passwordToggle,
    'password-generate-btn': generateBtn,
    'password-generated-hint': generatedHint,
    'password-requirements': passwordRequirements,
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    document: {
      getElementById: (id: string) => values[id],
      querySelectorAll: () => [ruleItem],
      querySelector: () => null,
    },
    exposeConversionExperiment: () => 'treatment',
    REG_EXP_PASSWORD_ASSIST: 'reg_password_instant_assist',
    generateCompliantStrongPassword: () => 'Abcdef123456!@#$',
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: (val: string) => ({ length: val.length >= 6 }),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: () => ({}),
    registerUser: async () => ({}),
    RegisterApiError: Error,
    window: { location: { search: '' } },
    navigator: {},
    URLSearchParams,
  })

  generateClick?.()
  expect(passwordEl.type).toBe('text')
  expect(toggleAttrs.get('aria-pressed')).toBe('true')
  expect(toggleAttrs.get('aria-label')).toBe('Hide password')
  expect(eyeOpen.classList.has('hidden')).toBe(true)
  expect(eyeClosed.classList.has('hidden')).toBe(false)
  expect(generatedHint.hidden).toBe(false)

  passwordListeners['capgo-password-reset']?.()
  expect(passwordEl.value).toBe('')
  expect(passwordEl.type).toBe('password')
  expect(passwordAttrs.has('aria-invalid')).toBe(false)
  expect(toggleAttrs.get('aria-pressed')).toBe('false')
  expect(toggleAttrs.get('aria-label')).toBe('Show password')
  expect(eyeOpen.classList.has('hidden')).toBe(false)
  expect(eyeClosed.classList.has('hidden')).toBe(true)
  expect(generatedHint.hidden).toBe(true)
  expect(passwordRequirements.hidden).toBe(true)
  expect(ruleItem.classList.has('is-met')).toBe(false)

  // Reveal and generate actions remain usable after switching back to password mode.
  toggleClick?.()
  expect(passwordEl.type).toBe('text')
  expect(toggleAttrs.get('aria-pressed')).toBe('true')
  toggleClick?.()
  expect(passwordEl.type).toBe('password')
  expect(generateBtn.hidden).toBe(false)
})

test('captcha token verified by the gate is preserved even if Turnstile expires during device collection', async () => {
  const source = readFileSync(new URL('./register.ts', import.meta.url), 'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*\n/gm, '')
  let handler: (event: { preventDefault(): void }) => Promise<void> = async () => {}
  const requests: any[] = []
  let currentToken = 'verified-token'
  const values: Record<string, unknown> = {
    registerForm: { querySelector: () => ({ disabled: false }), addEventListener: (_name: string, callback: typeof handler) => (handler = callback) },
    email: { value: 'signup@example.com' },
    password: { value: 'Password123!', setAttribute() {}, removeAttribute() {}, focus() {} },
  }
  runInNewContext(new Bun.Transpiler({ loader: 'ts' }).transformSync(source), {
    document: { getElementById: (id: string) => values[id], querySelectorAll: () => [], querySelector: () => ({}) },
    registerUser: async (request: unknown) => {
      requests.push(request)
      throw new Error('Stop before redirect')
    },
    RegisterApiError: Error,
    getPasswordRequirementErrors: () => [],
    getPasswordRuleStatus: () => ({}),
    formatPasswordRequirementErrors: () => '',
    getSignupUserMetadataForRegistration: () => ({}),
    getSignupAttributionForEvents: () => ({}),
    getRegistrationDevice: async () => {
      // Simulate Turnstile expiring and clearing the widget token while device collection is awaited.
      currentToken = ''
      return { registration_device_type: 'desktop' }
    },
    Toastify: () => ({ showToast() {} }),
    window: {
      location: { search: '' },
      turnstile: { getResponse: () => currentToken, reset() {} },
    },
    navigator: {},
    URLSearchParams,
  })
  await handler({ preventDefault() {} })
  expect(requests).toHaveLength(1)
  expect(requests[0].captcha_token).toBe('verified-token')
})
