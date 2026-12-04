import { afterEach, describe, expect, it } from 'bun:test'

type Listener = (event: Event) => void | Promise<void>

class FakeElement {
  id = ''
  value = ''
  textContent = ''
  disabled = false
  readOnly = false
  noValidate = false
  validity = { typeMismatch: false }
  dataset: Record<string, string> = {}
  attributes = new Map<string, string>()
  focused = false
  scrolled = false
  listeners = new Map<string, Listener[]>()
  submitButton: FakeElement | null = null

  addEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? []
    this.listeners.set(
      type,
      list.filter((entry) => entry !== listener),
    )
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
  }

  focus() {
    this.focused = true
  }

  scrollIntoView() {
    this.scrolled = true
  }

  querySelector(selector: string) {
    if (selector === 'button[type="submit"]') return this.submitButton
    return null
  }

  async dispatch(type: string, event: Event = { preventDefault() {} } as unknown as Event) {
    const list = [...(this.listeners.get(type) ?? [])]
    for (const listener of list) {
      await listener(event)
    }
  }
}

const originalDocument = globalThis.document
const originalWindow = globalThis.window
const originalFetch = globalThis.fetch
let importCounter = 0

afterEach(() => {
  globalThis.document = originalDocument
  globalThis.window = originalWindow
  globalThis.fetch = originalFetch
})

async function setupForm(
  options: {
    turnstileToken?: string
    fetchImpl?: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>
    posthogCapture?: (event: string, props: Record<string, unknown>) => void
    messages?: Partial<Record<string, string>>
  } = {},
) {
  const form = new FakeElement()
  const emailInput = new FakeElement()
  const status = new FakeElement()
  const submitButton = new FakeElement()
  submitButton.textContent = 'Subscribe'
  form.submitButton = submitButton
  const turnstileWidget = new FakeElement()

  const hiddenMessages = new Map<string, FakeElement>()
  const defaults: Record<string, string> = {
    'security-advisory-msg-success': 'Check your inbox to confirm your subscription.',
    'security-advisory-msg-invalid-email': 'Enter a valid email address.',
    'security-advisory-msg-unavailable': 'Sign-up is temporarily unavailable. Try again later.',
    'security-advisory-msg-network': 'We could not reach the server. Check your connection and try again.',
    'security-advisory-msg-loading': 'Submitting...',
    'security-advisory-msg-captcha-required': 'Complete the verification check, then try again.',
    ...options.messages,
  }
  for (const [id, text] of Object.entries(defaults)) {
    const el = new FakeElement()
    el.textContent = text
    hiddenMessages.set(id, el)
  }

  const docListeners = new Map<string, Listener[]>()
  const elements: Record<string, FakeElement> = {
    'security-advisory-subscribe-form': form,
    'security-advisory-email': emailInput,
    'security-advisory-subscribe-status': status,
    'security-advisory-turnstile': turnstileWidget,
  }

  let currentToken = options.turnstileToken ?? ''
  let resetCalls = 0

  globalThis.document = {
    getElementById(id: string) {
      return elements[id] ?? hiddenMessages.get(id) ?? null
    },
    addEventListener(type: string, listener: Listener) {
      const list = docListeners.get(type) ?? []
      list.push(listener)
      docListeners.set(type, list)
    },
    removeEventListener(type: string, listener: Listener) {
      const list = docListeners.get(type) ?? []
      docListeners.set(
        type,
        list.filter((entry) => entry !== listener),
      )
    },
    dispatchEvent(event: Event) {
      const list = [...(docListeners.get(event.type) ?? [])]
      for (const listener of list) void listener(event)
      return true
    },
  } as unknown as Document

  globalThis.window = {
    turnstile: {
      getResponse: () => currentToken,
      reset: () => {
        resetCalls += 1
        currentToken = ''
      },
    },
    posthog: options.posthogCapture ? { capture: options.posthogCapture } : undefined,
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  } as unknown as Window & typeof globalThis

  globalThis.fetch = (
    options.fetchImpl ?? (async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
  ) as unknown as typeof fetch

  importCounter += 1
  await import(`./security-advisory-subscribe.ts?test=${importCounter}`)

  return {
    form,
    emailInput,
    status,
    submitButton,
    getResetCalls: () => resetCalls,
    setToken: (token: string) => {
      currentToken = token
    },
  }
}

describe('security-advisory-subscribe', () => {
  it('invalid email focuses input, marks aria-invalid, and does not reset Turnstile', async () => {
    const { form, emailInput, status, getResetCalls } = await setupForm({
      turnstileToken: 'solved-token',
      messages: { 'security-advisory-msg-invalid-email': 'Localized invalid email error.' },
    })
    expect(form.noValidate).toBe(true)

    emailInput.value = 'not-an-email@'
    await form.dispatch('submit')

    expect(emailInput.focused).toBe(true)
    expect(emailInput.attributes.get('aria-invalid')).toBe('true')
    expect(emailInput.attributes.get('aria-describedby')).toBe('security-advisory-subscribe-status')
    expect(status.textContent).toBe('Localized invalid email error.')
    expect(status.dataset.tone).toBe('error')
    expect(getResetCalls()).toBe(0)

    await emailInput.dispatch('input')
    expect(emailInput.attributes.has('aria-invalid')).toBe(false)
    expect(emailInput.attributes.has('aria-describedby')).toBe(false)
  })

  it('rejects addresses flagged by native email validity.typeMismatch before submitting', async () => {
    let called = false
    const { form, emailInput, status, getResetCalls } = await setupForm({
      turnstileToken: 'solved-token',
      fetchImpl: async () => {
        called = true
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      },
    })

    emailInput.value = 'person@example!.com'
    emailInput.validity = { typeMismatch: true }
    await form.dispatch('submit')

    expect(called).toBe(false)
    expect(emailInput.attributes.get('aria-invalid')).toBe('true')
    expect(emailInput.attributes.get('aria-describedby')).toBe('security-advisory-subscribe-status')
    expect(status.dataset.tone).toBe('error')
    expect(getResetCalls()).toBe(0)
  })

  it('keeps success state when analytics throws after a 200 response', async () => {
    let sentBody = ''
    const { form, emailInput, status, submitButton, getResetCalls } = await setupForm({
      turnstileToken: 'valid-token',
      posthogCapture: () => {
        throw new Error('blocked tracker')
      },
      fetchImpl: async (_url, init) => {
        sentBody = String(init?.body ?? '')
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      },
    })

    emailInput.value = '  Security@Example.COM  '
    await form.dispatch('submit')

    expect(JSON.parse(sentBody)).toEqual({ email: 'security@example.com' })
    expect(emailInput.value).toBe('')
    expect(status.textContent).toBe('Check your inbox to confirm your subscription.')
    expect(status.dataset.tone).toBe('success')
    expect(submitButton.disabled).toBe(false)
    expect(submitButton.attributes.has('aria-busy')).toBe(false)
    expect(getResetCalls()).toBe(1)
  })

  it('waits briefly for a Turnstile token that arrives just after submit', async () => {
    let called = false
    const { form, emailInput, status, setToken } = await setupForm({
      turnstileToken: '',
      fetchImpl: async () => {
        called = true
        return new Response(JSON.stringify({ ok: true }), { status: 201 })
      },
    })

    emailInput.value = 'team@example.com'
    setTimeout(() => {
      setToken('late-token')
      document.dispatchEvent(new CustomEvent('capgo-security-advisory-turnstile', { detail: { kind: 'success', code: 'late-token' } }))
    }, 20)

    await form.dispatch('submit')

    expect(called).toBe(true)
    expect(status.dataset.tone).toBe('success')
  })
})
