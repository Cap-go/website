import { afterEach, describe, expect, it } from 'bun:test'
import { initBlogCommunityModal } from './blog-community-modal'

type Listener = (event: any) => void | Promise<void>

class FakeElement {
  id = ''
  value = ''
  textContent = ''
  disabled = false
  src = ''
  async = false
  onerror: (() => void) | null = null
  dataset: Record<string, string> = {}
  attributes = new Map<string, string>()
  listeners = new Map<string, Listener[]>()
  focused = false
  opened = false
  closed = false
  resetCalls = 0
  submitButton: FakeElement | null = null
  valid = true
  rect = { top: -850, height: 1000 }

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

  checkValidity() {
    return this.valid
  }

  reset() {
    this.resetCalls += 1
  }

  showModal() {
    this.opened = true
    this.closed = false
  }

  close() {
    this.closed = true
    this.opened = false
    void this.dispatch('close')
  }

  getBoundingClientRect() {
    return this.rect
  }

  querySelector(selector: string) {
    if (selector === 'button[type="submit"]') return this.submitButton
    return null
  }

  async dispatch(type: string, event: Record<string, unknown> = {}) {
    const payload = { preventDefault() {}, ...event }
    const list = [...(this.listeners.get(type) ?? [])]
    for (const listener of list) {
      await listener(payload)
    }
  }
}

const originalDocument = globalThis.document
const originalWindow = globalThis.window
const originalFetch = globalThis.fetch
const originalLocalStorage = globalThis.localStorage

afterEach(() => {
  globalThis.document = originalDocument
  globalThis.window = originalWindow
  globalThis.fetch = originalFetch
  globalThis.localStorage = originalLocalStorage
})

interface SetupOptions {
  sitekey?: string
  turnstileMode?: 'ready' | 'delayed-callback' | 'delayed-poll' | 'render-throw' | 'script-error' | 'never'
  fetchImpl?: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>
  turnstileWaitMs?: number
  turnstilePollMs?: number
  tokenDelayMs?: number
  requestTimeoutMs?: number
}

function setupModal(options: SetupOptions = {}) {
  const dialog = new FakeElement()
  dialog.id = 'blog-community-modal'
  dialog.dataset.sitekey = options.sitekey ?? 'site-key-123'

  const article = new FakeElement()
  const form = new FakeElement()
  const input = new FakeElement()
  const status = new FakeElement()
  const submit = new FakeElement()
  submit.textContent = 'Subscribe'
  form.submitButton = submit
  const turnstileContainer = new FakeElement()
  const discord = new FakeElement()
  const innerCard = new FakeElement()

  const messages: Record<string, string> = {
    'blog-community-msg-success': 'You are subscribed.',
    'blog-community-msg-error': 'Something went wrong.',
    'blog-community-msg-invalid': 'Enter a valid email.',
    'blog-community-msg-captcha': 'Complete the captcha check.',
    'blog-community-msg-loading': 'Subscribing...',
  }
  const elements = new Map<string, FakeElement>([
    ['blog-community-modal', dialog],
    ['blog-community-form', form],
    ['blog-community-email', input],
    ['blog-community-status', status],
    ['blog-community-turnstile', turnstileContainer],
    ['blog-community-discord', discord],
  ])
  for (const [id, text] of Object.entries(messages)) {
    const span = new FakeElement()
    span.textContent = text
    elements.set(id, span)
  }

  const storage = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value)
    },
    removeItem: (key: string) => {
      storage.delete(key)
    },
    clear: () => storage.clear(),
    key: () => null,
    length: 0,
  } as Storage

  const appendedScripts: FakeElement[] = []
  globalThis.document = {
    getElementById: (id: string) => elements.get(id) ?? null,
    querySelector: (selector: string) => {
      if (selector === 'article.prose') return article
      if (selector === 'dialog[open]') return dialog.opened ? dialog : null
      return null
    },
    createElement: () => new FakeElement(),
    head: {
      appendChild: (script: FakeElement) => {
        appendedScripts.push(script)
        if (options.turnstileMode === 'script-error') {
          setTimeout(() => script.onerror?.(), 5)
        }
        return script
      },
    },
  } as unknown as Document

  const windowListeners = new Map<string, Listener[]>()
  let currentToken = options.turnstileMode === 'ready' || !options.turnstileMode ? 'ready-token' : ''
  const resetWidgetIds: Array<string | undefined> = []
  let renderedCallback: ((token: string) => void) | undefined

  const turnstileApi =
    options.turnstileMode === 'script-error'
      ? undefined
      : {
          render: (_container: HTMLElement, opts: { callback?: (token: string) => void }) => {
            if (options.turnstileMode === 'render-throw') throw new Error('render boom')
            renderedCallback = opts.callback
            const tokenDelayMs = options.tokenDelayMs ?? 15
            if (options.turnstileMode === 'delayed-callback') {
              setTimeout(() => renderedCallback?.('callback-token'), tokenDelayMs)
            } else if (options.turnstileMode === 'delayed-poll') {
              setTimeout(() => {
                currentToken = 'polled-token'
              }, tokenDelayMs)
            }
            return 'widget-1'
          },
          getResponse: () => currentToken,
          reset: (id?: string) => {
            resetWidgetIds.push(id)
            currentToken = ''
          },
        }

  const fakeWindow = {
    turnstile: turnstileApi,
    addEventListener: (type: string, listener: Listener) => {
      const list = windowListeners.get(type) ?? []
      list.push(listener)
      windowListeners.set(type, list)
    },
    removeEventListener: (type: string, listener: Listener) => {
      const list = windowListeners.get(type) ?? []
      windowListeners.set(
        type,
        list.filter((entry) => entry !== listener),
      )
    },
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  globalThis.window = fakeWindow as unknown as Window & typeof globalThis

  globalThis.fetch = (options.fetchImpl ?? (async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))) as unknown as typeof fetch

  initBlogCommunityModal({
    turnstileWaitMs: options.turnstileWaitMs ?? 120,
    turnstilePollMs: options.turnstilePollMs ?? 10,
    requestTimeoutMs: options.requestTimeoutMs ?? 1000,
  })

  return {
    article,
    dialog,
    form,
    input,
    status,
    submit,
    innerCard,
    storage,
    appendedScripts,
    resetWidgetIds,
    triggerScroll: async () => {
      for (const fn of (windowListeners.get('scroll') ?? []).slice()) await fn({})
    },
  }
}

describe('blog-community-modal', () => {
  it('stays closed before 80% of the article and opens past it', async () => {
    const { article, dialog, triggerScroll } = setupModal()
    article.rect = { top: -700, height: 1000 }
    await triggerScroll()
    expect(dialog.opened).toBe(false)
    article.rect = { top: -800, height: 1000 }
    await triggerScroll()
    expect(dialog.opened).toBe(true)
  })

  it('marks aria-invalid and focuses input on invalid email, clears on input, and does not reset Turnstile', async () => {
    const { form, input, status, resetWidgetIds } = setupModal()
    input.value = 'not-an-email'
    input.valid = false

    await form.dispatch('submit')

    expect(input.focused).toBe(true)
    expect(input.attributes.get('aria-invalid')).toBe('true')
    expect(input.attributes.get('aria-describedby')).toBe('blog-community-status')
    expect(status.textContent).toBe('Enter a valid email.')
    expect(status.dataset.tone).toBe('error')
    expect(resetWidgetIds).toEqual([])

    await input.dispatch('input')
    expect(input.attributes.has('aria-invalid')).toBe(false)
    expect(input.attributes.has('aria-describedby')).toBe(false)
  })

  it('waits asynchronously for Turnstile token, sets aria-busy and loading text, attaches timeout signal, and does not reset widget on success', async () => {
    let seenToken = ''
    let seenSignal: AbortSignal | null | undefined
    let busyDuringFetch: string | undefined
    let labelDuringFetch = ''
    const { dialog, form, input, status, submit, storage, resetWidgetIds } = setupModal({
      turnstileMode: 'delayed-callback',
      fetchImpl: async (_url, init) => {
        seenToken = new Headers(init?.headers).get('X-Turnstile-Token') ?? ''
        seenSignal = init?.signal
        busyDuringFetch = submit.attributes.get('aria-busy')
        labelDuringFetch = submit.textContent
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      },
    })

    input.value = 'reader@example.com'
    await form.dispatch('submit')

    expect(seenToken).toBe('callback-token')
    expect(seenSignal).toBeInstanceOf(AbortSignal)
    expect(busyDuringFetch).toBe('true')
    expect(labelDuringFetch).toBe('Subscribing...')
    expect(submit.disabled).toBe(false)
    expect(submit.attributes.has('aria-busy')).toBe(false)
    expect(submit.textContent).toBe('Subscribe')
    expect(status.textContent).toBe('You are subscribed.')
    expect(status.dataset.tone).toBe('success')
    expect(dialog.dataset.subscribed).toBe('1')
    expect(storage.get('capgo_blog_community_modal')).toBe('subscribed')
    expect(resetWidgetIds).toEqual([])
  })

  it('maps HTTP 403 to captcha error, 400 to invalid email, and 500 to generic error while resetting rendered widget', async () => {
    let nextStatus = 403
    const { form, input, status, resetWidgetIds } = setupModal({
      turnstileMode: 'ready',
      fetchImpl: async () => new Response(JSON.stringify({ error: 'failed' }), { status: nextStatus }),
    })

    input.value = 'reader@example.com'
    await form.dispatch('submit')
    expect(status.textContent).toBe('Complete the captcha check.')
    expect(status.dataset.tone).toBe('error')
    expect(resetWidgetIds).toEqual(['widget-1'])

    // Restore token via polling on subsequent calls
    const second = setupModal({
      turnstileMode: 'ready',
      fetchImpl: async () => new Response(JSON.stringify({ error: 'invalid_email' }), { status: 400 }),
    })
    second.input.value = 'reader@example.com'
    await second.form.dispatch('submit')
    expect(second.status.textContent).toBe('Enter a valid email.')
    expect(second.input.attributes.get('aria-invalid')).toBe('true')
    expect(second.resetWidgetIds).toEqual(['widget-1'])

    nextStatus = 500
    const third = setupModal({
      turnstileMode: 'ready',
      fetchImpl: async () => new Response(JSON.stringify({ error: 'upstream_failed' }), { status: 500 }),
    })
    third.input.value = 'reader@example.com'
    await third.form.dispatch('submit')
    expect(third.status.textContent).toBe('Something went wrong.')
    expect(third.resetWidgetIds).toEqual(['widget-1'])
  })

  it('handles script.onerror, missing sitekey, and throwing render() without calling reset(undefined)', async () => {
    const scriptErr = setupModal({ turnstileMode: 'script-error' })
    scriptErr.input.value = 'reader@example.com'
    await scriptErr.form.dispatch('submit')
    expect(scriptErr.status.textContent).toBe('Complete the captcha check.')
    expect(scriptErr.submit.disabled).toBe(false)
    expect(scriptErr.resetWidgetIds).toEqual([])

    const missingKey = setupModal({ sitekey: '' })
    missingKey.input.value = 'reader@example.com'
    await missingKey.form.dispatch('submit')
    expect(missingKey.status.textContent).toBe('Complete the captcha check.')
    expect(missingKey.resetWidgetIds).toEqual([])

    const renderThrow = setupModal({ turnstileMode: 'render-throw' })
    renderThrow.input.value = 'reader@example.com'
    await renderThrow.form.dispatch('submit')
    expect(renderThrow.status.textContent).toBe('Complete the captcha check.')
    expect(renderThrow.resetWidgetIds).toEqual([])
  })

  it('ignores text-selection drags onto backdrop and backdrop clicks while submitting, but closes on true idle backdrop clicks', async () => {
    let releaseFetch!: () => void
    const pendingFetch = new Promise<Response>((resolve) => {
      releaseFetch = () => resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    })
    const { dialog, form, input, innerCard, storage, triggerScroll } = setupModal({
      turnstileMode: 'ready',
      fetchImpl: () => pendingFetch,
    })

    await triggerScroll()
    expect(dialog.opened).toBe(true)

    // Drag starting inside modal card and releasing on backdrop must not dismiss
    await dialog.dispatch('pointerdown', { target: innerCard })
    await dialog.dispatch('click', { target: dialog })
    expect(dialog.closed).toBe(false)

    // Mid-submit backdrop click must not dismiss or snooze
    input.value = 'reader@example.com'
    const submitPromise = form.dispatch('submit')
    await Promise.resolve()
    await dialog.dispatch('pointerdown', { target: dialog })
    await dialog.dispatch('click', { target: dialog })
    expect(dialog.closed).toBe(false)
    expect(storage.has('capgo_blog_community_modal')).toBe(false)

    releaseFetch()
    await submitPromise
    expect(storage.get('capgo_blog_community_modal')).toBe('subscribed')

    // Separate modal: idle backdrop pointerdown + click closes and records snooze timestamp
    const idle = setupModal({ turnstileMode: 'ready' })
    await idle.triggerScroll()
    await idle.dialog.dispatch('pointerdown', { target: idle.dialog })
    await idle.dialog.dispatch('click', { target: idle.dialog })
    expect(idle.dialog.closed).toBe(true)
    expect(Number(idle.storage.get('capgo_blog_community_modal'))).toBeGreaterThan(0)
  })

  it('does not reset Turnstile when token acquisition times out before sending a request, and starts request timeout after token resolves', async () => {
    // 1. Token timeout before fetch must NOT reset the in-progress Turnstile widget
    const timedOut = setupModal({ turnstileMode: 'never', turnstileWaitMs: 30, turnstilePollMs: 10 })
    await timedOut.triggerScroll()
    timedOut.input.value = 'reader@example.com'
    await timedOut.form.dispatch('submit')
    expect(timedOut.status.textContent).toBe('Complete the captcha check.')
    expect(timedOut.resetWidgetIds).toEqual([])

    // 2. Request timeout starts AFTER Turnstile token resolves, not before
    let observedAbortedOnFetch = true
    const delayed = setupModal({
      turnstileMode: 'delayed-callback',
      tokenDelayMs: 60,
      turnstileWaitMs: 120,
      requestTimeoutMs: 40,
      fetchImpl: async (_url, init) => {
        observedAbortedOnFetch = Boolean(init?.signal?.aborted)
        await new Promise((r) => setTimeout(r, 10))
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      },
    })
    await delayed.triggerScroll()
    delayed.input.value = 'reader@example.com'
    await delayed.form.dispatch('submit')
    expect(observedAbortedOnFetch).toBe(false)
    expect(delayed.status.dataset.tone).toBe('success')
  })
})
