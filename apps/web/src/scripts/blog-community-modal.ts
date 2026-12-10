const STORAGE_KEY = 'capgo_blog_community_modal'
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000
const DEFAULT_TURNSTILE_WAIT_MS = 5000
const DEFAULT_TURNSTILE_POLL_MS = 100
const DEFAULT_REQUEST_TIMEOUT_MS = 25_000

interface TurnstileRenderOptions {
  sitekey: string
  theme?: string
  size?: string
  appearance?: string
  callback?: (token: string) => void
  'error-callback'?: () => void
  'timeout-callback'?: () => void
  'expired-callback'?: () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  getResponse: (widgetId?: string) => string | undefined
  reset: (widgetId?: string) => void
}

export interface BlogCommunityModalOptions {
  turnstileWaitMs?: number
  turnstilePollMs?: number
  requestTimeoutMs?: number
}

function isValidEmail(email: string): boolean {
  if (!email || /\s/.test(email)) return false
  const atIndex = email.indexOf('@')
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false
  const domain = email.slice(atIndex + 1)
  return domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.') && !domain.includes('..')
}

function createTimeoutSignal(timeoutMs: number): { signal: AbortSignal | undefined; cleanup: () => void } {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} }
  }
  if (typeof AbortController !== 'undefined') {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), timeoutMs)
    return {
      signal: controller.signal,
      cleanup: () => window.clearTimeout(timer),
    }
  }
  return { signal: undefined, cleanup: () => {} }
}

export function initBlogCommunityModal(options: BlogCommunityModalOptions = {}): void {
  const turnstileWaitMs = options.turnstileWaitMs ?? DEFAULT_TURNSTILE_WAIT_MS
  const turnstilePollMs = options.turnstilePollMs ?? DEFAULT_TURNSTILE_POLL_MS
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS

  const dialog = document.getElementById('blog-community-modal') as HTMLDialogElement | null
  const article = document.querySelector('article.prose')
  const form = document.getElementById('blog-community-form') as HTMLFormElement | null
  const input = document.getElementById('blog-community-email') as HTMLInputElement | null
  const status = document.getElementById('blog-community-status') as HTMLElement | null
  const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]') ?? null
  const defaultSubmitLabel = submit?.textContent?.trim() ?? ''

  const msg = (id: string) => document.getElementById(`blog-community-msg-${id}`)?.textContent?.trim() ?? ''
  const track = (action: string, props: Record<string, unknown> = {}) => {
    try {
      ;(window as unknown as { posthog?: { capture: (event: string, properties: Record<string, unknown>) => void } }).posthog?.capture('blog_community_modal', {
        action,
        ...props,
      })
    } catch {
      // Analytics failures must never break modal interaction or subscription feedback.
    }
  }
  const store = (value: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {}
  }
  const setStatus = (text: string, tone: 'neutral' | 'success' | 'error' = 'neutral') => {
    if (!status) return
    status.textContent = text
    status.dataset.tone = tone
  }

  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
  } catch {}
  const snoozed = saved === 'subscribed' || (saved !== null && Date.now() - Number(saved) < SNOOZE_MS)

  let widgetId: string | undefined
  let latestToken = ''
  let turnstileFailed = false
  let turnstileScriptLoading = false
  let isSubmitting = false
  let backdropPointerDown = false
  const tokenWaiters = new Set<(token: string) => void>()

  const turnstile = (): TurnstileApi | undefined => (window as unknown as { turnstile?: TurnstileApi }).turnstile

  const resolveWaiters = (token: string) => {
    const waiters = Array.from(tokenWaiters)
    tokenWaiters.clear()
    for (const resolve of waiters) resolve(token)
  }

  const getTurnstileToken = (): string => {
    if (latestToken) return latestToken
    if (widgetId === undefined) return ''
    try {
      const token = turnstile()?.getResponse?.(widgetId) ?? ''
      return typeof token === 'string' ? token.trim() : ''
    } catch {
      return ''
    }
  }

  function renderTurnstile() {
    const container = document.getElementById('blog-community-turnstile')
    const sitekey = dialog?.dataset.sitekey?.trim() ?? ''
    if (!sitekey) {
      turnstileFailed = true
      resolveWaiters('')
      return
    }
    const api = turnstile()
    if (!container || widgetId !== undefined || !api || typeof api.render !== 'function') return

    try {
      widgetId = api.render(container, {
        sitekey,
        theme: 'dark',
        size: 'flexible',
        appearance: 'interaction-only',
        callback: (token: string) => {
          const trimmed = typeof token === 'string' ? token.trim() : ''
          if (trimmed) {
            latestToken = trimmed
            turnstileFailed = false
            resolveWaiters(trimmed)
          }
        },
        'error-callback': () => {
          latestToken = ''
          turnstileFailed = true
          resolveWaiters('')
        },
        'timeout-callback': () => {
          latestToken = ''
          turnstileFailed = true
          resolveWaiters('')
        },
        'expired-callback': () => {
          latestToken = ''
        },
      })
    } catch {
      turnstileFailed = true
      resolveWaiters('')
    }
  }

  function loadTurnstile() {
    const sitekey = dialog?.dataset.sitekey?.trim() ?? ''
    if (!sitekey) {
      turnstileFailed = true
      resolveWaiters('')
      return
    }
    if (turnstile()) {
      renderTurnstile()
      return
    }
    if (turnstileScriptLoading) return
    turnstileScriptLoading = true
    ;(window as unknown as { capgoBlogCommunityTurnstileLoaded?: () => void }).capgoBlogCommunityTurnstileLoaded = () => {
      turnstileScriptLoading = false
      renderTurnstile()
    }
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=capgoBlogCommunityTurnstileLoaded'
    script.async = true
    script.onerror = () => {
      turnstileScriptLoading = false
      turnstileFailed = true
      resolveWaiters('')
    }
    document.head.appendChild(script)
  }

  async function waitForTurnstileToken(): Promise<string> {
    const immediate = getTurnstileToken()
    if (immediate) return immediate
    if (turnstileFailed) return ''

    if (widgetId === undefined) loadTurnstile()
    const afterLoad = getTurnstileToken()
    if (afterLoad) return afterLoad
    if (turnstileFailed) return ''

    return new Promise((resolve) => {
      let settled = false
      const finish = (token: string) => {
        if (settled) return
        settled = true
        tokenWaiters.delete(finish)
        window.clearInterval(pollTimer)
        window.clearTimeout(timeoutTimer)
        resolve(token)
      }

      tokenWaiters.add(finish)
      const pollTimer = window.setInterval(() => {
        if (turnstileFailed) {
          finish('')
          return
        }
        const token = getTurnstileToken()
        if (token) finish(token)
      }, turnstilePollMs)
      const timeoutTimer = window.setTimeout(() => finish(getTurnstileToken()), turnstileWaitMs)
    })
  }

  function markEmailInvalid() {
    if (!input) return
    input.setAttribute('aria-invalid', 'true')
    if (status) input.setAttribute('aria-describedby', 'blog-community-status')
    input.focus()
  }

  function clearEmailInvalid() {
    if (!input) return
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-describedby')
  }

  function onScroll() {
    if (!dialog || !article || document.querySelector('dialog[open]')) return
    const rect = article.getBoundingClientRect()
    if (-rect.top < rect.height * 0.5) return
    window.removeEventListener('scroll', onScroll)
    dialog.showModal()
    loadTurnstile()
    track('shown')
  }

  if (dialog && !snoozed) {
    if (article) {
      window.addEventListener('scroll', onScroll, { passive: true })
    }
    dialog.addEventListener('close', () => {
      if (dialog.dataset.subscribed) return
      store(String(Date.now()))
      track('dismissed')
    })
    dialog.addEventListener('pointerdown', (event) => {
      backdropPointerDown = event.target === dialog
    })
    dialog.addEventListener('click', (event) => {
      const startedOnBackdrop = backdropPointerDown
      backdropPointerDown = false
      if (isSubmitting) return
      if (startedOnBackdrop && event.target === dialog) dialog.close()
    })
    document.getElementById('blog-community-discord')?.addEventListener('click', () => track('discord_click'))
  }

  input?.addEventListener('input', () => {
    clearEmailInvalid()
  })

  form?.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!input || !submit || isSubmitting || submit.disabled) return

    const email = input.value.trim()
    const nativeInvalid = typeof input.checkValidity === 'function' ? !input.checkValidity() : Boolean(input.validity?.typeMismatch)
    if (nativeInvalid || !isValidEmail(email)) {
      markEmailInvalid()
      setStatus(msg('invalid'), 'error')
      return
    }
    clearEmailInvalid()

    isSubmitting = true
    submit.disabled = true
    submit.setAttribute('aria-busy', 'true')
    const loadingText = msg('loading')
    if (loadingText) submit.textContent = loadingText
    setStatus(loadingText)

    let subscribed = false
    let tokenUsed = false
    let cleanupTimeout: () => void = () => {}
    try {
      const token = await waitForTurnstileToken()
      if (!token) {
        setStatus(msg('captcha'), 'error')
        return
      }
      tokenUsed = true
      const { signal, cleanup } = createTimeoutSignal(requestTimeoutMs)
      cleanupTimeout = cleanup

      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Turnstile-Token': token },
        body: JSON.stringify({ email }),
        signal,
      })
      track('subscribe', { ok: res.ok, status: res.status })
      if (res.ok) {
        subscribed = true
        store('subscribed')
        if (dialog) dialog.dataset.subscribed = '1'
        form.reset()
        setStatus(msg('success'), 'success')
        return
      }
      if (res.status === 400) {
        markEmailInvalid()
        setStatus(msg('invalid'), 'error')
      } else if (res.status === 403) {
        setStatus(msg('captcha'), 'error')
      } else {
        setStatus(msg('error'), 'error')
      }
    } catch {
      setStatus(msg('error'), 'error')
    } finally {
      cleanupTimeout()
      isSubmitting = false
      submit.disabled = false
      submit.removeAttribute('aria-busy')
      if (defaultSubmitLabel) submit.textContent = defaultSubmitLabel
      if (tokenUsed) {
        latestToken = ''
      }
      if (tokenUsed && widgetId !== undefined && !subscribed) {
        try {
          turnstile()?.reset?.(widgetId)
        } catch {}
      }
    }
  })
}
