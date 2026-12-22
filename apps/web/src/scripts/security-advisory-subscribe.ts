import {
  SECURITY_ADVISORY_SUBSCRIBE_URL,
  SECURITY_ADVISORY_TURNSTILE_SITE_KEY,
  isSecurityAdvisorySubscribeFormReady,
} from '@/config/securityAdvisorySubscribe'

interface TurnstileRenderOptions {
  sitekey: string
  theme?: 'light' | 'dark' | 'auto'
  size?: 'normal' | 'compact' | 'flexible'
  appearance?: 'always' | 'execute' | 'interaction-only'
  execution?: 'render' | 'execute'
  callback?: (token: string) => void
  'before-interactive-callback'?: () => void
  'after-interactive-callback'?: () => void
  'error-callback'?: (code?: string) => boolean | void
  'expired-callback'?: () => void
  'timeout-callback'?: () => void
}

interface TurnstileApi {
  render?: (container: HTMLElement, options: TurnstileRenderOptions) => string
  execute?: (containerOrWidgetId?: HTMLElement | string) => void
  getResponse?: (widgetId?: string) => string | undefined
  reset?: (widgetId?: string) => void
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=capgoSecurityAdvisoryTurnstileLoaded'
const TURNSTILE_WAIT_MS = 10_000
const TURNSTILE_POLL_MS = 100

function isValidEmail(email: string): boolean {
  if (!email || /\s/.test(email)) return false
  const atIndex = email.indexOf('@')
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false
  const domain = email.slice(atIndex + 1)
  return domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.') && !domain.includes('..')
}

const form = document.getElementById('security-advisory-subscribe-form') as HTMLFormElement | null
const emailInput = document.getElementById('security-advisory-email') as HTMLInputElement | null
const status = document.getElementById('security-advisory-subscribe-status') as HTMLElement | null
const submitButton = form?.querySelector('button[type="submit"]') as HTMLButtonElement | null

function pageMessage(id: string, fallback: string): string {
  const text = document.getElementById(id)?.textContent?.trim()
  return text || fallback
}

const messages = {
  success: pageMessage('security-advisory-msg-success', form?.dataset.successMessage ?? 'Check your inbox to confirm your subscription.'),
  invalidEmail: pageMessage('security-advisory-msg-invalid-email', form?.dataset.invalidEmailMessage ?? 'Enter a valid email address.'),
  unavailable: pageMessage('security-advisory-msg-unavailable', form?.dataset.unavailableMessage ?? 'Sign-up is temporarily unavailable. Try again later.'),
  network: pageMessage('security-advisory-msg-network', form?.dataset.networkMessage ?? 'We could not reach the server. Check your connection and try again.'),
  loading: pageMessage('security-advisory-msg-loading', form?.dataset.loadingMessage ?? 'Submitting...'),
  captchaRequired: pageMessage('security-advisory-msg-captcha-required', form?.dataset.captchaRequiredMessage ?? 'Complete the verification check, then try again.'),
}

const subscribeUrl = SECURITY_ADVISORY_SUBSCRIBE_URL.trim()
const defaultSubmitLabel = submitButton?.textContent?.trim() ?? 'Subscribe'
let isSubmitting = false

let widgetId: string | undefined
let latestToken = ''
let turnstileExecuting = false
let turnstileNeedsReset = false
let interactiveRequired = false
let turnstileScriptLoading = false
let executePendingAfterRender = false
const tokenWaiters = new Set<(token: string) => void>()

function turnstileApi(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile
}

function resolveWaiters(token: string) {
  const waiters = Array.from(tokenWaiters)
  tokenWaiters.clear()
  for (const resolve of waiters) resolve(token)
}

function getTurnstileToken(): string {
  if (latestToken) return latestToken
  try {
    const api = turnstileApi()
    const token = widgetId !== undefined ? api?.getResponse?.(widgetId) : api?.getResponse?.()
    return typeof token === 'string' ? token.trim() : ''
  } catch {
    return ''
  }
}

function resetTurnstile() {
  latestToken = ''
  turnstileExecuting = false
  turnstileNeedsReset = false
  interactiveRequired = false
  try {
    const api = turnstileApi()
    if (widgetId !== undefined) api?.reset?.(widgetId)
    else api?.reset?.()
  } catch {}
}

function renderTurnstile() {
  const container = document.getElementById('security-advisory-turnstile')
  const api = turnstileApi()
  if (!container || widgetId !== undefined || typeof api?.render !== 'function') return

  const sitekey = container.dataset?.sitekey?.trim() || SECURITY_ADVISORY_TURNSTILE_SITE_KEY.trim()
  if (!sitekey) return

  try {
    widgetId = api.render(container, {
      sitekey,
      theme: 'dark',
      size: 'flexible',
      appearance: 'interaction-only',
      execution: 'execute',
      callback: (token: string) => {
        const trimmed = typeof token === 'string' ? token.trim() : ''
        if (!trimmed) return
        latestToken = trimmed
        turnstileExecuting = false
        turnstileNeedsReset = false
        interactiveRequired = false
        resolveWaiters(trimmed)
      },
      'before-interactive-callback': () => {
        interactiveRequired = true
        turnstileExecuting = false
        container.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        resolveWaiters('')
      },
      'after-interactive-callback': () => {
        interactiveRequired = false
      },
      'error-callback': () => {
        latestToken = ''
        turnstileExecuting = false
        turnstileNeedsReset = true
        interactiveRequired = false
        resolveWaiters('')
        return true
      },
      'expired-callback': () => {
        latestToken = ''
        turnstileExecuting = false
        turnstileNeedsReset = true
        interactiveRequired = false
      },
      'timeout-callback': () => {
        latestToken = ''
        turnstileExecuting = false
        turnstileNeedsReset = true
        interactiveRequired = false
        resolveWaiters('')
      },
    })
  } catch {
    turnstileExecuting = false
    executePendingAfterRender = false
    resolveWaiters('')
    return
  }

  if (executePendingAfterRender) {
    executePendingAfterRender = false
    executeTurnstile()
  }
}

function loadTurnstile() {
  if (widgetId !== undefined) return
  if (typeof turnstileApi()?.render === 'function') {
    renderTurnstile()
    return
  }
  if (turnstileScriptLoading) return
  if (typeof document.createElement !== 'function' || !document.head?.appendChild) return

  turnstileScriptLoading = true
  ;(window as unknown as { capgoSecurityAdvisoryTurnstileLoaded?: () => void }).capgoSecurityAdvisoryTurnstileLoaded = () => {
    turnstileScriptLoading = false
    renderTurnstile()
  }
  const script = document.createElement('script')
  script.src = TURNSTILE_SCRIPT_SRC
  script.async = true
  script.defer = true
  script.onerror = () => {
    turnstileScriptLoading = false
    executePendingAfterRender = false
    resolveWaiters('')
  }
  document.head.appendChild(script)
}

function executeTurnstile() {
  if (getTurnstileToken() || interactiveRequired) return
  if (widgetId === undefined) {
    executePendingAfterRender = true
    loadTurnstile()
    return
  }
  if (turnstileNeedsReset) resetTurnstile()
  if (turnstileExecuting) return

  const api = turnstileApi()
  if (typeof api?.execute !== 'function') return

  turnstileExecuting = true
  try {
    api.execute(widgetId)
  } catch {
    turnstileExecuting = false
    turnstileNeedsReset = true
    resolveWaiters('')
  }
}

async function waitForTurnstileToken(): Promise<string> {
  const immediate = getTurnstileToken()
  if (immediate) return immediate
  if (interactiveRequired) return ''

  executeTurnstile()
  const afterExecute = getTurnstileToken()
  if (afterExecute) return afterExecute
  if (turnstileNeedsReset || interactiveRequired) return ''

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
      const token = getTurnstileToken()
      if (token) finish(token)
    }, TURNSTILE_POLL_MS)
    const timeoutTimer = window.setTimeout(() => {
      const token = getTurnstileToken()
      if (!token && !interactiveRequired) {
        turnstileExecuting = false
        turnstileNeedsReset = true
      }
      finish(token)
    }, TURNSTILE_WAIT_MS)
  })
}

function setStatus(text: string, tone: 'neutral' | 'success' | 'error' | 'loading') {
  if (!status) return
  status.textContent = text
  status.dataset.tone = tone === 'loading' ? 'neutral' : tone
}

function trackSubscribe(props: Record<string, unknown>) {
  try {
    ;(window as unknown as { posthog?: { capture: (event: string, properties: Record<string, unknown>) => void } }).posthog?.capture(
      'capacitor_security_advisory_subscribe',
      props,
    )
  } catch (error) {
    console.error('Security advisory tracking failed', error)
  }
}

function markEmailInvalid() {
  if (!emailInput) return
  emailInput.setAttribute?.('aria-invalid', 'true')
  if (status) emailInput.setAttribute?.('aria-describedby', 'security-advisory-subscribe-status')
  emailInput.focus?.()
}

function clearEmailInvalid() {
  if (!emailInput) return
  emailInput.removeAttribute?.('aria-invalid')
  emailInput.removeAttribute?.('aria-describedby')
}

async function handleSubmit(event: Event) {
  event.preventDefault()
  if (!emailInput || !submitButton || isSubmitting || submitButton.disabled) return

  const email = emailInput.value.trim().toLowerCase()
  if (emailInput.validity?.typeMismatch || !isValidEmail(email)) {
    markEmailInvalid()
    setStatus(messages.invalidEmail, 'error')
    return
  }
  clearEmailInvalid()

  if (!isSecurityAdvisorySubscribeFormReady()) {
    setStatus(messages.unavailable, 'error')
    return
  }

  isSubmitting = true
  submitButton.disabled = true
  submitButton.setAttribute?.('aria-busy', 'true')
  emailInput.readOnly = true
  submitButton.textContent = messages.loading
  setStatus(messages.loading, 'loading')

  let shouldResetTurnstile = false
  try {
    const turnstileToken = await waitForTurnstileToken()
    if (!turnstileToken) {
      setStatus(messages.captchaRequired, 'error')
      const captchaWidget = document.getElementById('security-advisory-turnstile')
      captchaWidget?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      return
    }

    shouldResetTurnstile = true
    const response = await fetch(subscribeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Turnstile-Token': turnstileToken,
      },
      body: JSON.stringify({ email }),
    })

    if (response.status >= 200 && response.status < 300) {
      emailInput.value = ''
      setStatus(messages.success, 'success')
      trackSubscribe({ ok: true, status: response.status })
      return
    }

    if (response.status === 400) {
      markEmailInvalid()
      setStatus(messages.invalidEmail, 'error')
    } else {
      setStatus(messages.unavailable, 'error')
    }
    trackSubscribe({ ok: false, status: response.status })
  } catch {
    setStatus(messages.network, 'error')
    trackSubscribe({ ok: false, network: true })
  } finally {
    isSubmitting = false
    submitButton.disabled = false
    submitButton.removeAttribute?.('aria-busy')
    emailInput.readOnly = false
    submitButton.textContent = defaultSubmitLabel
    if (shouldResetTurnstile) resetTurnstile()
  }
}

emailInput?.addEventListener('input', () => {
  clearEmailInvalid()
})

emailInput?.addEventListener('focus', () => {
  executeTurnstile()
})

if (form) {
  form.noValidate = true
  form.addEventListener('submit', handleSubmit)
  loadTurnstile()
}
