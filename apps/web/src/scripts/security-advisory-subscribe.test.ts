import { afterEach, describe, expect, it } from 'bun:test'

type Listener = (event: Event) => void | Promise<void>

interface MockTurnstileOptions {
  sitekey: string
  theme?: string
  size?: string
  appearance?: string
  execution?: string
  callback?: (token: string) => void
  'before-interactive-callback'?: () => void
  'after-interactive-callback'?: () => void
  'error-callback'?: (code?: string) => boolean | void
  'expired-callback'?: () => void
  'timeout-callback'?: () => void
}

class FakeElement {
  id = ''
  value = ''
  textContent = ''
  src = ''
  async = false
  defer = false
  onerror: (() => void) | null = null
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
    deferTurnstileScript?: boolean
    throwOnGetResponse?: boolean
    onExecute?: (callbacks: MockTurnstileOptions, executeCount: number) => void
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
  turnstileWidget.dataset.sitekey = '1x00000000000000000000AA'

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

  const elements: Record<string, FakeElement> = {
    'security-advisory-subscribe-form': form,
    'security-advisory-email': emailInput,
    'security-advisory-subscribe-status': status,
    'security-advisory-turnstile': turnstileWidget,
  }

  let currentToken = options.turnstileToken ?? ''
  let renderCalls = 0
  let executeCalls = 0
  let resetCalls = 0
  let renderedOptions: MockTurnstileOptions | null = null
  const appendedScripts: FakeElement[] = []

  const mockTurnstile = {
    render: (_container: HTMLElement, opts: MockTurnstileOptions) => {
      renderCalls += 1
      renderedOptions = opts
      return 'widget-1'
    },
    execute: (_widgetId?: string) => {
      executeCalls += 1
      if (renderedOptions) options.onExecute?.(renderedOptions, executeCalls)
    },
    getResponse: () => {
      if (options.throwOnGetResponse) throw new Error('Widget not ready')
      return currentToken
    },
    reset: () => {
      resetCalls += 1
      currentToken = ''
    },
  }

  globalThis.document = {
    head: {
      appendChild(el: FakeElement) {
        appendedScripts.push(el)
        return el
      },
    },
    createElement() {
      return new FakeElement()
    },
    getElementById(id: string) {
      return elements[id] ?? hiddenMessages.get(id) ?? null
    },
  } as unknown as Document

  const win: Record<string, unknown> = {
    turnstile: options.deferTurnstileScript ? undefined : mockTurnstile,
    posthog: options.posthogCapture ? { capture: options.posthogCapture } : undefined,
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  globalThis.window = win as unknown as Window & typeof globalThis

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
    turnstileWidget,
    appendedScripts,
    mockTurnstile,
    win,
    getRenderCalls: () => renderCalls,
    getExecuteCalls: () => executeCalls,
    getResetCalls: () => resetCalls,
    getRenderedOptions: () => renderedOptions,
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

  it('renders Turnstile once with execution=execute and interaction-only, and executes on submit when no token is ready', async () => {
    let sentToken = ''
    const { form, emailInput, status, getRenderCalls, getExecuteCalls, getRenderedOptions } = await setupForm({
      turnstileToken: '',
      onExecute: (opts) => {
        setTimeout(() => opts.callback?.('executed-token'), 15)
      },
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    expect(getRenderCalls()).toBe(1)
    expect(getRenderedOptions()?.execution).toBe('execute')
    expect(getRenderedOptions()?.appearance).toBe('interaction-only')

    emailInput.value = 'team@example.com'
    await form.dispatch('submit')

    expect(getRenderCalls()).toBe(1)
    expect(getExecuteCalls()).toBe(1)
    expect(sentToken).toBe('executed-token')
    expect(status.dataset.tone).toBe('success')
  })

  it('recovers after a Turnstile error by resetting and re-executing on the next submit', async () => {
    let sentToken = ''
    const { form, emailInput, status, getExecuteCalls, getResetCalls } = await setupForm({
      turnstileToken: '',
      onExecute: (opts, count) => {
        if (count === 1) {
          setTimeout(() => opts['error-callback']?.('600010'), 10)
        } else {
          setTimeout(() => opts.callback?.('recovered-token'), 10)
        }
      },
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    emailInput.value = 'team@example.com'
    await form.dispatch('submit')
    expect(status.dataset.tone).toBe('error')
    expect(status.textContent).toBe('Complete the verification check, then try again.')

    await form.dispatch('submit')
    expect(getExecuteCalls()).toBe(2)
    expect(getResetCalls()).toBe(2) // 1 reset before retry + 1 reset after success
    expect(sentToken).toBe('recovered-token')
    expect(status.dataset.tone).toBe('success')
  })

  it('surfaces interactive challenge without resetting widget, then submits once user completes it', async () => {
    let sentToken = ''
    const { form, emailInput, status, turnstileWidget, getResetCalls, getRenderedOptions } = await setupForm({
      turnstileToken: '',
      onExecute: (opts) => {
        setTimeout(() => opts['before-interactive-callback']?.(), 10)
      },
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    emailInput.value = 'team@example.com'
    await form.dispatch('submit')

    expect(status.dataset.tone).toBe('error')
    expect(status.textContent).toBe('Complete the verification check, then try again.')
    expect(turnstileWidget.scrolled).toBe(true)
    expect(getResetCalls()).toBe(0)

    getRenderedOptions()?.callback?.('interactive-solved-token')
    await form.dispatch('submit')

    expect(sentToken).toBe('interactive-solved-token')
    expect(status.dataset.tone).toBe('success')
    expect(getResetCalls()).toBe(1)
  })

  it('handles throwing getResponse and deferred Turnstile script load cleanly', async () => {
    let sentToken = ''
    const { form, emailInput, status, appendedScripts, mockTurnstile, win } = await setupForm({
      deferTurnstileScript: true,
      throwOnGetResponse: true,
      onExecute: (opts) => {
        setTimeout(() => opts.callback?.('deferred-token'), 10)
      },
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    expect(appendedScripts.length).toBe(1)
    expect(appendedScripts[0].src).toContain('render=explicit')

    emailInput.value = 'team@example.com'
    const submitPromise = form.dispatch('submit')
    setTimeout(() => {
      win.turnstile = mockTurnstile
      ;(win.capgoSecurityAdvisoryTurnstileLoaded as (() => void) | undefined)?.()
    }, 15)
    await submitPromise

    expect(sentToken).toBe('deferred-token')
    expect(status.dataset.tone).toBe('success')
  })

  it('pre-warms Turnstile on email focus without re-executing before submit', async () => {
    let sentToken = ''
    const { form, emailInput, status, getExecuteCalls, getRenderedOptions } = await setupForm({
      turnstileToken: '',
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    await emailInput.dispatch('focus')
    expect(getExecuteCalls()).toBe(1)

    getRenderedOptions()?.callback?.('prewarmed-token')
    emailInput.value = 'team@example.com'
    await form.dispatch('submit')

    expect(getExecuteCalls()).toBe(1)
    expect(sentToken).toBe('prewarmed-token')
    expect(status.dataset.tone).toBe('success')
  })

  it('recovers after an expired token by resetting and re-executing on submit', async () => {
    let sentToken = ''
    const { form, emailInput, status, getExecuteCalls, getResetCalls, getRenderedOptions } = await setupForm({
      turnstileToken: '',
      onExecute: (opts) => {
        setTimeout(() => opts.callback?.('refreshed-token'), 10)
      },
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    getRenderedOptions()?.callback?.('stale-token')
    getRenderedOptions()?.['expired-callback']?.()

    emailInput.value = 'team@example.com'
    await form.dispatch('submit')

    expect(getExecuteCalls()).toBe(1)
    expect(getResetCalls()).toBe(2)
    expect(sentToken).toBe('refreshed-token')
    expect(status.dataset.tone).toBe('success')
  })

  it('recovers after a Turnstile timeout and fails fast when execute throws synchronously', async () => {
    let sentToken = ''
    let shouldThrow = false
    const { form, emailInput, status, mockTurnstile, getExecuteCalls, getResetCalls } = await setupForm({
      turnstileToken: '',
      onExecute: (opts, count) => {
        if (shouldThrow) throw new Error('execute failed')
        if (count === 1) {
          setTimeout(() => opts['timeout-callback']?.(), 10)
        } else {
          setTimeout(() => opts.callback?.('post-timeout-token'), 10)
        }
      },
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>
        sentToken = headers?.['X-Turnstile-Token'] ?? ''
        return new Response(JSON.stringify({ ok: true }), { status: 202 })
      },
    })

    emailInput.value = 'team@example.com'
    await form.dispatch('submit')
    expect(status.dataset.tone).toBe('error')

    shouldThrow = true
    const start = Date.now()
    await form.dispatch('submit')
    expect(Date.now() - start).toBeLessThan(1000)
    expect(status.dataset.tone).toBe('error')

    shouldThrow = false
    expect(typeof mockTurnstile.execute).toBe('function')
    await form.dispatch('submit')
    expect(getExecuteCalls()).toBe(3)
    expect(getResetCalls()).toBe(3)
    expect(sentToken).toBe('post-timeout-token')
    expect(status.dataset.tone).toBe('success')
  })
})
