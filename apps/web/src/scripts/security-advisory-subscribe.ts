import { SECURITY_ADVISORY_SUBSCRIBE_URL, isSecurityAdvisorySubscribeFormReady } from '@/config/securityAdvisorySubscribe'

function isValidEmail(email: string): boolean {
  if (!email || /\s/.test(email)) return false
  const atIndex = email.indexOf('@')
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false
  const domain = email.slice(atIndex + 1)
  return domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.') && !domain.includes('..')
}
const TURNSTILE_WAIT_MS = 5000
const TURNSTILE_POLL_MS = 100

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

function turnstileApi(): { getResponse: () => string; reset: () => void } | undefined {
  return (window as { turnstile?: { getResponse: () => string; reset: () => void } }).turnstile
}

function resetTurnstile() {
  turnstileApi()?.reset?.()
}

function getTurnstileToken(): string {
  const token = turnstileApi()?.getResponse?.() ?? ''
  return typeof token === 'string' ? token.trim() : ''
}

async function waitForTurnstileToken(): Promise<string> {
  const immediate = getTurnstileToken()
  if (immediate) return immediate

  return new Promise((resolve) => {
    let settled = false
    const finish = (token: string) => {
      if (settled) return
      settled = true
      document.removeEventListener('capgo-security-advisory-turnstile', onEvent)
      window.clearInterval(pollTimer)
      window.clearTimeout(timeoutTimer)
      resolve(token)
    }

    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: string; code?: string }>).detail
      if (detail?.kind === 'success') {
        const token = typeof detail.code === 'string' && detail.code.trim() ? detail.code.trim() : getTurnstileToken()
        if (token) finish(token)
      } else if (detail?.kind === 'error' || detail?.kind === 'timeout') {
        finish('')
      }
    }

    document.addEventListener('capgo-security-advisory-turnstile', onEvent)
    const pollTimer = window.setInterval(() => {
      const token = getTurnstileToken()
      if (token) finish(token)
    }, TURNSTILE_POLL_MS)
    const timeoutTimer = window.setTimeout(() => finish(getTurnstileToken()), TURNSTILE_WAIT_MS)
  })
}

function setStatus(text: string, tone: 'neutral' | 'success' | 'error' | 'loading') {
  if (!status) return
  status.textContent = text
  status.dataset.tone = tone === 'loading' ? 'neutral' : tone
}

function trackSubscribe(props: Record<string, unknown>) {
  try {
    ;(window as { posthog?: { capture: (event: string, properties: Record<string, unknown>) => void } }).posthog?.capture('capacitor_security_advisory_subscribe', props)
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

if (form) {
  form.noValidate = true
  form.addEventListener('submit', handleSubmit)
}
