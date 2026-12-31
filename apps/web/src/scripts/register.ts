import { getSignupAttributionForEvents, getSignupUserMetadataForRegistration } from '@/lib/attribution'
import {
  buildConsoleRedirectTarget,
  captureModularPricingSelectionFromSearch,
  clearModularPricingLocaleSwitch,
  clearModularPricingSelection,
  decorateConsoleLoginUrl,
  markModularPricingLocaleSwitch,
  resolveModularLocaleSwitchTargetPath,
  toModularSelectionEventProps,
  type ModularSelectionStorageEnv,
  type ModularSelectionStorageLike,
} from '@/lib/modularPricing'
import { formatPasswordRequirementErrors, getPasswordRequirementErrors, getPasswordRuleStatus, isValidEmail, RegisterApiError, registerUser } from '@/services/registration'
import { getRegistrationDevice } from '@/services/registration-device'
import Toastify from 'toastify-js'

const form = document.getElementById('registerForm') as HTMLFormElement | null
const email = document.getElementById('email') as HTMLInputElement
const password = document.getElementById('password') as HTMLInputElement
const submitButton = form?.querySelector('button[type="submit"]') as HTMLButtonElement

function getModularStorageEnv(): ModularSelectionStorageEnv {
  let storage: ModularSelectionStorageLike | null = null
  try {
    storage = window.sessionStorage ?? null
  } catch {
    storage = null
  }
  return {
    sessionStorage: storage,
    document,
    location: window.location,
    performance: window.performance ?? null,
  }
}

// Capture any sanitized modular pricing selection once on load: the stored copy may expire while the form is open.
const modularSelection = captureModularPricingSelectionFromSearch(window.location?.search, getModularStorageEnv())
if (modularSelection) {
  document.querySelectorAll?.<HTMLAnchorElement>('a[href^="https://console.capgo.app/login"]').forEach((anchor) => {
    const href = anchor.getAttribute('href')
    if (href) anchor.setAttribute('href', decorateConsoleLoginUrl(href, modularSelection))
  })
  // Preserve selection across same-tab register locale switches even when Referrer-Policy: strict-origin strips paths.
  document.addEventListener?.('click', (event) => {
    const mouseEvent = event as MouseEvent
    if (mouseEvent.defaultPrevented || mouseEvent.button !== 0 || mouseEvent.metaKey || mouseEvent.ctrlKey || mouseEvent.shiftKey || mouseEvent.altKey) {
      return
    }
    const target = mouseEvent.target as Element | null
    const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!anchor || anchor.hasAttribute?.('download')) return
    const linkTarget = anchor.getAttribute?.('target')?.trim()
    if (linkTarget && linkTarget !== '_self') return
    const baseOrigin =
      window.location?.origin ||
      (window.location?.protocol && window.location?.hostname ? `${window.location.protocol}//${window.location.hostname}` : 'https://capgo.app')
    const targetPath = resolveModularLocaleSwitchTargetPath(anchor.getAttribute('href'), baseOrigin)
    if (targetPath) markModularPricingLocaleSwitch(targetPath, getModularStorageEnv())
    else clearModularPricingLocaleSwitch(getModularStorageEnv())
  })
}

let isSubmitting = false

const NETWORK_ERROR_FALLBACK = 'We could not reach Capgo. Check your connection or VPN and try again. If it keeps failing, email support@capgo.app.'
const CAPTCHA_REQUIRED_FALLBACK = 'Check “Verify you are human” above, then try again.'
const INVALID_EMAIL_FALLBACK = 'Enter a valid email address, for example name@company.com.'

// Localized copy rendered as hidden text nodes in register.astro.
function pageText(id: string): string | undefined {
  return document.getElementById(id)?.textContent?.trim() || undefined
}

// The button label says what is happening during the captcha wait, the request and the redirect,
// so a slow signup never looks frozen.
const submitLabel = submitButton?.textContent ?? ''
// The disabled button is not announced, so the same text also goes to a polite live region.
const submitStatus = document.getElementById('registerStatus')
function setSubmitLabel(text: string | undefined) {
  if (!submitButton || !text) return
  submitButton.textContent = text
  submitButton.setAttribute?.('aria-busy', 'true')
  if (submitStatus) submitStatus.textContent = text
}
function restoreSubmitLabel() {
  if (!submitButton) return
  if (submitLabel) submitButton.textContent = submitLabel
  submitButton.removeAttribute?.('aria-busy')
  if (submitStatus) submitStatus.textContent = ''
}

// The checklist shows only the rules still missing, from focus on and live while typing, and hides once all are met.
// After a rejected submit the missing rules turn red, so a second click visibly points at what to fix.
const passwordRequirements = document.getElementById('password-requirements') as HTMLElement | null
let passwordRulesFlagged = false
// Visitors re-click submit while fixing the password: report each rejected password once, not every click.
const reportedWeakPasswords = new Set<string>()

function syncPasswordRules() {
  const status = getPasswordRuleStatus(password.value)
  document.querySelectorAll<HTMLElement>('[data-password-rule]').forEach((item) => {
    const met = Boolean(status[item.dataset.passwordRule as keyof typeof status])
    item.hidden = met
    item.classList.toggle('is-missing', passwordRulesFlagged && !met)
  })
  const allMet = Object.values(status).every(Boolean)
  if (passwordRequirements) passwordRequirements.hidden = allMet
  return allMet
}

password?.addEventListener?.('input', () => {
  syncPasswordRules()
  if (password.hasAttribute('aria-invalid') && getPasswordRequirementErrors(password.value).length === 0) {
    password.removeAttribute('aria-invalid')
  }
})
password?.addEventListener?.('focus', syncPasswordRules)

const passwordToggle = document.getElementById('password-toggle') as HTMLButtonElement | null
passwordToggle?.addEventListener('click', () => {
  const show = password.type === 'password'
  password.type = show ? 'text' : 'password'
  passwordToggle.setAttribute('aria-pressed', String(show))
  passwordToggle.setAttribute('aria-label', (show ? passwordToggle.dataset.labelHide : passwordToggle.dataset.labelShow) ?? '')
  passwordToggle.querySelector('[data-eye-open]')?.classList.toggle('hidden', show)
  passwordToggle.querySelector('[data-eye-closed]')?.classList.toggle('hidden', !show)
})

// Turnstile can fail on its own (timeouts, blocked iframes, flaky networks). Retry quietly a couple of times,
// then tell the visitor what to change, instead of asking them to tick a box that never appeared.
const captchaStatus = document.getElementById('captcha-status') as HTMLElement | null
const captchaBox = document.getElementById('captcha-box') as HTMLElement | null
const captchaRetry = document.getElementById('captcha-retry') as HTMLButtonElement | null
const CAPTCHA_AUTO_RETRIES = 2
let captchaFailures = 0
let captchaTimeoutReported = false

function setCaptchaStatus(text: string | undefined) {
  if (!captchaStatus) return
  captchaStatus.textContent = text ?? ''
  captchaStatus.classList.toggle('hidden', !text)
}

// Highlights the "Verify you are human" box above the submit button so it is not missed.
function setCaptchaInteractive(on: boolean) {
  captchaBox?.toggleAttribute?.('data-interactive', on)
}

document.addEventListener?.('capgo-turnstile', (event) => {
  const { kind, code } = (event as CustomEvent<{ kind: string; code?: string }>).detail ?? {}
  const turnstile = (window as any).turnstile
  if (kind === 'success') {
    setCaptchaInteractive(false)
    setCaptchaStatus(undefined)
    return
  }
  // Turnstile is about to show the interactive checkbox: highlight it and say what to do before the visitor submits.
  if (kind === 'beforeinteractive') {
    setCaptchaInteractive(true)
    setCaptchaStatus((form as HTMLElement | null)?.dataset?.captchaRequired || CAPTCHA_REQUIRED_FALLBACK)
    return
  }
  if (kind === 'expired') {
    turnstile?.reset?.()
    return
  }
  // A timeout means the interactive "Verify you are human" box was shown but not ticked in time. Turnstile
  // (refresh-timeout=auto) already swaps in a fresh box and fires this again on every refresh while the tab stays
  // open, and again after each later token expiry: report it once per page load, point at the box, and do not reset
  // (that only restarts the countdown).
  if (kind === 'timeout') {
    if (!captchaTimeoutReported) (window as any).posthog?.capture('website_signup_error', { stage: 'captcha', code: 'turnstile_timeout' })
    captchaTimeoutReported = true
    setCaptchaStatus((form as HTMLElement | null)?.dataset?.captchaRequired || CAPTCHA_REQUIRED_FALLBACK)
    return
  }
  setCaptchaInteractive(false)
  captchaFailures++
  // Turnstile also retries errors on its own: stop reporting once the visitor is told what to change.
  if (captchaFailures <= CAPTCHA_AUTO_RETRIES + 1) {
    ;(window as any).posthog?.capture('website_signup_error', { stage: 'captcha', code: `turnstile_${kind}`, turnstile_code: code, attempt: captchaFailures })
  }
  if (captchaFailures <= CAPTCHA_AUTO_RETRIES) {
    setCaptchaStatus(captchaStatus?.dataset.retrying)
    window.setTimeout(() => turnstile?.reset?.(), 1500)
  } else {
    setCaptchaStatus(captchaStatus?.dataset.blocked)
    captchaRetry?.classList.remove('hidden')
  }
})

// Out of automatic retries: let the visitor retry after changing what the hint says (blocker, VPN), without reloading.
captchaRetry?.addEventListener?.('click', () => {
  captchaFailures = 0
  captchaRetry.classList.add('hidden')
  setCaptchaStatus(captchaStatus?.dataset.retrying)
  ;(window as any).turnstile?.reset?.()
})

const emailExistsAlert = document.getElementById('email-exists-alert') as HTMLElement | null

function getCaptchaId() {
  if (!(window as any).turnstile) {
    return undefined
  }
  // getResponse throws until the widget has rendered: treat that as "no token yet" so the wait keeps polling.
  try {
    return (window as any).turnstile.getResponse() as string
  } catch {
    return undefined
  }
}

// The interaction-only widget is invisible while it works, and a token is also cleared after each failed attempt
// (tokens are single use). A quick submit, an autofilled form or a retry after an error lands before the next token:
// wait for it instead of asking the visitor to tick a box they cannot see.
const CAPTCHA_WAIT_MS = 10_000
const CAPTCHA_POLL_MS = 250
async function waitForCaptchaId() {
  for (let waited = 0; !getCaptchaId() && waited < CAPTCHA_WAIT_MS; waited += CAPTCHA_POLL_MS) {
    await new Promise((resolve) => setTimeout(resolve, CAPTCHA_POLL_MS))
  }
  return getCaptchaId()
}

// The DataFast script sets this cookie on every capgo.app page. Sending it lets the API record the signup goal: the
// browser event alone was lost whenever the script had not loaded before the redirect, mostly on mobile.
function getDatafastVisitorId(): string | undefined {
  try {
    const cookie = typeof document.cookie === 'string' ? document.cookie : ''
    const match = cookie.match(/(?:^|;\s*)datafast_visitor_id=([^;]+)/)
    return match ? decodeURIComponent(match[1]) : undefined
  } catch {
    return undefined
  }
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// Send hashed user data to the OpenAI ads pixel before the conversion so it can be matched
async function trackOpenAIRegistration(userId: string | undefined) {
  const oaiq = (window as any).oaiq
  if (!oaiq) return
  let eventId: string | undefined
  try {
    const user: Record<string, string> = {
      email_sha256: await sha256Hex(email.value.trim().toLowerCase()),
    }
    if (userId) {
      user.external_id_sha256 = await sha256Hex(userId.trim())
      // event_id reuses the hash so a server-side event can dedupe without exposing the raw ID
      eventId = `registration_${user.external_id_sha256}`
    }
    oaiq('init', { user })
  } catch (error) {
    console.error('OpenAI pixel user data error', error)
  }
  if (eventId) oaiq('measure', 'registration_completed', { type: 'customer_action' }, { event_id: eventId })
  else oaiq('measure', 'registration_completed', { type: 'customer_action' })
}

form?.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (isSubmitting || submitButton.disabled) return
  ;(window as any).posthog?.capture('website_signup_submit')
  if (emailExistsAlert) emailExistsAlert.hidden = true

  // Pasted addresses often carry spaces: use the trimmed value everywhere.
  const trimmedEmail = email.value.trim()
  if (!isValidEmail(trimmedEmail)) {
    email.setAttribute?.('aria-invalid', 'true')
    email.focus?.()
    return Toastify({
      text: pageText('registerInvalidEmail') || INVALID_EMAIL_FALLBACK,
      style: {
        background: '#e7000b',
      },
    }).showToast()
  }
  email.removeAttribute?.('aria-invalid')

  const passwordErrors = getPasswordRequirementErrors(password.value)
  if (passwordErrors.length > 0) {
    if (!reportedWeakPasswords.has(password.value)) (window as any).posthog?.capture('website_signup_error', { stage: 'validation', code: 'weak_password' })
    reportedWeakPasswords.add(password.value)
    password.setAttribute('aria-invalid', 'true')
    password.focus()
    // Missing rules show in the checklist under the field; only the byte limit, which it does not list, needs a toast.
    passwordRulesFlagged = true
    if (!syncPasswordRules()) return
    return Toastify({
      text: formatPasswordRequirementErrors(passwordErrors),
      duration: 8000,
      style: { background: '#e7000b' },
    }).showToast()
  }
  password.removeAttribute('aria-invalid')

  isSubmitting = true
  submitButton.disabled = true
  setSubmitLabel(pageText('registerSubmitting'))
  const captchaWidget = document.querySelector('.cf-turnstile')
  if (captchaWidget && !(await waitForCaptchaId())) {
    isSubmitting = false
    submitButton.disabled = false
    restoreSubmitLabel()
    // The usual cause is an unticked "Verify you are human" box: point at it instead of suggesting a refresh that wipes the form.
    ;(window as any).posthog?.capture('website_signup_error', { stage: 'validation', code: 'captcha_missing' })
    ;(captchaWidget as HTMLElement).scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    return Toastify({
      text: (form as HTMLElement | null)?.dataset?.captchaRequired || CAPTCHA_REQUIRED_FALLBACK,
      style: { background: '#e7000b' },
    }).showToast()
  }

  let user
  try {
    // Bounded inside getRegistrationDevice: a slow or failed parser download never blocks the signup.
    const device = await Promise.resolve(getRegistrationDevice(navigator.userAgent, navigator.maxTouchPoints)).catch(() => ({}))
    const datafastVisitorId = getDatafastVisitorId()
    user = await registerUser({
      email: trimmedEmail,
      password: password.value,
      captcha_token: getCaptchaId() || undefined,
      ...device,
      ...getSignupUserMetadataForRegistration(),
      ...(datafastVisitorId ? { datafast_visitor_id: datafastVisitorId } : {}),
    })
  } catch (error) {
    isSubmitting = false
    submitButton.disabled = false
    restoreSubmitLabel()
    ;(window as any).turnstile?.reset?.()
    const code = error instanceof RegisterApiError ? error.code : 'transport'
    ;(window as any).posthog?.capture('website_signup_error', { stage: 'auth', code })
    // An existing account is not a failure to retry: point straight at sign in and password reset.
    if ((code === 'email_exists' || code === 'user_already_exists') && emailExistsAlert) {
      emailExistsAlert.hidden = false
      return
    }
    if (code === 'weak_password') {
      password.setAttribute('aria-invalid', 'true')
      password.focus()
    }
    return Toastify({
      text: code === 'transport' ? (form as HTMLElement | null)?.dataset?.networkError || NETWORK_ERROR_FALLBACK : (error as Error).message,
      duration: code === 'transport' || code === 'weak_password' ? 8000 : 3000,
      style: {
        background: '#e7000b',
      },
    }).showToast()
  }
  // The account exists from here on: confirm it, and never let a tracker error keep the visitor on this page.
  setSubmitLabel(pageText('registerRedirecting'))
  const modularEventProps = toModularSelectionEventProps(modularSelection)
  try {
    // Trackers load after the page; a fast signup waits briefly for them so the conversion is still recorded.
    await (window as any).capgoThirdParty?.ready(1500)
    await trackOpenAIRegistration((user as any)?.user?.id)
    // Only when the API could not record it (no visitor cookie yet, or DataFast did not answer in time).
    if (!user.datafast_signup_tracked && (window as any).datafast) {
      ;(window as any).datafast('signup', { email: trimmedEmail, ...modularEventProps })
    }
    if ((window as any).posthog) {
      ;(window as any).posthog.capture('user_signed_up', {
        signup_confirmation: 'client',
        email: trimmedEmail,
        ...getSignupAttributionForEvents(),
        ...modularEventProps,
      })
    }
  } catch (error) {
    console.error('Signup tracking failed', error)
  }
  const consoleUrl = new URL('https://console.capgo.app/login/')
  consoleUrl.searchParams.set('access_token', user.session.access_token)
  consoleUrl.searchParams.set('refresh_token', user.session.refresh_token)
  consoleUrl.searchParams.set('to', buildConsoleRedirectTarget('/app', modularSelection))
  await new Promise((resolve) => setTimeout(resolve, 400))
  // Clear only when leaving: a reload during the wait can still pass the choice on through the sign-in link.
  clearModularPricingSelection(getModularStorageEnv())
  window.location.href = consoleUrl.toString()
})

if (form) form.noValidate = true
