import { deriveUsage, estimateCost, getPlanMonthlyPrice, recommendPlan, usageRowState, type CreditStep, type PricingPlan } from '@/lib/pricingCalculator'
import { formatDisplay, onCurrencyChange, planAmount, usdToDisplay } from '@/scripts/currency'

export type PricingCalculatorData = {
  plans: (PricingPlan & { stripeId?: string })[]
  steps: CreditStep[]
}

const MAU_STOPS = [
  100, 500, 1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000, 3_000_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000,
]
const APP_STOPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50]
const BUILD_STOPS = [0, 1, 2, 4, 6, 8, 10, 15, 20, 30, 50, 100]

function formatCount(num: number) {
  if (num >= 1_000_000) return `${+(num / 1_000_000).toFixed(1)}M`
  if (num >= 10_000) return `${+(num / 1_000).toFixed(0)}k`
  if (num >= 1_000) return `${+(num / 1_000).toFixed(1)}k`
  return Math.round(num).toLocaleString('en-US')
}

function formatBuildTime(seconds: number) {
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = minutes / 60
  return `${(+hours.toFixed(hours < 10 ? 1 : 0)).toLocaleString('en-US')} h`
}

// Amounts are in the display currency, see localized() below.
function formatAmount(value: number) {
  return formatDisplay(value, 'cents')
}

function nearestStopIndex(stops: number[], value: number) {
  let best = 0
  for (let index = 1; index < stops.length; index += 1) {
    if (Math.abs(stops[index] - value) < Math.abs(stops[best] - value)) best = index
  }
  return best
}

// Plans at their Stripe price for the visitor's currency and regional tier (as on the plan cards);
// credit rates are converted at the rate Stripe sells the plans at.
function localized({ plans, steps }: PricingCalculatorData) {
  return {
    plans: plans.map((plan) => ({
      ...plan,
      price_m: (plan.stripeId ? planAmount(plan.stripeId, 'month') : null) ?? usdToDisplay(plan.price_m),
      price_y: (plan.stripeId ? planAmount(plan.stripeId, 'year') : null) ?? usdToDisplay(plan.price_y),
    })),
    steps: steps.map((step) => ({ ...step, price_per_unit: usdToDisplay(step.price_per_unit) })),
  }
}

export function setupPricingCalculator(data: PricingCalculatorData) {
  let { plans, steps } = localized(data)
  const modalElement = document.getElementById('pricing-calculator-modal')
  if (!(modalElement instanceof HTMLDialogElement)) return
  const modal = modalElement

  if (modal.parentElement !== document.body) document.body.appendChild(modal)

  const all = <T extends Element>(selector: string) => Array.from(modal.querySelectorAll<T>(selector))
  const one = <T extends Element>(selector: string) => modal.querySelector<T>(selector)
  const setText = (selector: string, value: string) => all(selector).forEach((element) => (element.textContent = value))

  // Number field + slider pairs. The slider snaps to stops, the field accepts any value.
  const fields = [
    { input: one<HTMLInputElement>('[data-pricing-calculator-mau]'), range: one<HTMLInputElement>('[data-pricing-calculator-mau-range]'), stops: MAU_STOPS },
    { input: one<HTMLInputElement>('[data-pricing-calculator-apps]'), range: one<HTMLInputElement>('[data-pricing-calculator-apps-range]'), stops: APP_STOPS },
    { input: one<HTMLInputElement>('[data-pricing-calculator-builds]'), range: one<HTMLInputElement>('[data-pricing-calculator-builds-range]'), stops: BUILD_STOPS },
  ]

  function paintRange(range: HTMLInputElement) {
    const percent = (Number(range.value) / Number(range.max || 1)) * 100
    range.style.setProperty('--fill', `${percent}%`)
  }

  for (const { input, range, stops } of fields) {
    if (!input || !range) continue
    range.max = String(stops.length - 1)
    range.value = String(nearestStopIndex(stops, Number(input.value) || 0))
    paintRange(range)
    range.addEventListener('input', () => {
      input.value = String(stops[Number(range.value)])
      paintRange(range)
      update()
    })
    input.addEventListener('input', () => {
      range.value = String(nearestStopIndex(stops, Number(input.value) || 0))
      paintRange(range)
      update()
    })
  }

  let userPickedPlan = false

  function isYearly() {
    return one<HTMLInputElement>('[data-pricing-calculator-billing]:checked')?.value === 'yearly'
  }

  function selectedPlanValue() {
    return one<HTMLInputElement>('[data-pricing-calculator-plan]:checked')?.value ?? null
  }

  function checkPlan(value: string) {
    const radio = one<HTMLInputElement>(`[data-pricing-calculator-plan][value="${value}"]`)
    if (radio) radio.checked = true
  }

  function update() {
    const [mau, apps, buildsPerMonth] = fields.map(({ input }) => Math.max(0, Number(input?.value) || 0))
    const checkedNumber = (selector: string) => Number(one<HTMLInputElement>(`${selector}:checked`)?.value) || 0
    const usage = deriveUsage(mau, {
      apps,
      buildsPerMonth,
      platforms: checkedNumber('[data-pricing-calculator-platforms]'),
      minutesPerBuild: checkedNumber('[data-pricing-calculator-build-profile]'),
    })
    const yearly = isYearly()
    const recommended = plans.length ? recommendPlan(plans, steps, usage, yearly) : null

    if (!userPickedPlan) checkPlan(recommended?.id ?? 'credits')
    const value = selectedPlanValue()
    const plan = value && value !== 'credits' ? (plans.find((candidate) => candidate.id === value) ?? null) : null
    const estimate = estimateCost(steps, usage, plan, yearly)

    for (const candidate of plans) {
      setText(`[data-pricing-calculator-plan-price="${candidate.id}"]`, formatAmount(Math.round(getPlanMonthlyPrice(candidate, yearly))))
      all<HTMLElement>(`[data-pricing-calculator-best-fit="${candidate.id}"]`).forEach((badge) => (badge.hidden = candidate.id !== recommended?.id))
    }

    const signup = one<HTMLAnchorElement>('[data-pricing-calculator-signup]')
    const isAdOffer = document.documentElement.dataset.offer === 'direct'
    if (plan && isAdOffer) signup?.setAttribute('aria-describedby', 'calculator-trial-note')
    else signup?.removeAttribute('aria-describedby')
    all<HTMLElement>('[data-pricing-calculator-cta-plan]').forEach((label) => (label.hidden = !plan))
    all<HTMLElement>('[data-pricing-calculator-enterprise]').forEach((note) => (note.hidden = plan?.name !== 'Enterprise'))
    all<HTMLElement>('[data-pricing-calculator-cta-payg]').forEach((label) => (label.hidden = !!plan))
    setText('[data-pricing-calculator-total]', steps.length || !plan ? formatAmount(estimate.totalMonthly) : '—')
    const paygName = one<HTMLInputElement>('[data-pricing-calculator-plan][value="credits"]')?.dataset.planName ?? ''
    setText('[data-pricing-calculator-plan-name]', plan?.name ?? paygName)
    setText('[data-pricing-calculator-plan-cost]', formatAmount(estimate.planMonthly))
    setText('[data-pricing-calculator-credits]', steps.length ? formatAmount(estimate.creditsMonthly) : '—')
    all<HTMLElement>('[data-pricing-calculator-plan-row]').forEach((row) => (row.hidden = !plan))
    all<HTMLElement>('[data-pricing-calculator-yearly-note]').forEach((note) => (note.hidden = !(plan && yearly)))
    all<HTMLElement>('[data-pricing-calculator-credits-note]').forEach((note) => (note.hidden = !!plan))

    const rows = [
      { key: 'mau', used: usage.mau, included: plan?.mau ?? 0, format: formatCount },
      { key: 'build', used: usage.buildSeconds, included: plan?.buildSeconds ?? 0, format: formatBuildTime },
    ]
    for (const row of rows) {
      const element = one<HTMLElement>(`[data-pricing-calculator-usage="${row.key}"]`)
      if (!element) continue
      const { over, fill } = usageRowState(row.used, row.included, !!plan)
      const bar = element.querySelector<HTMLElement>('[data-usage-bar]')
      if (bar) {
        bar.style.width = `${fill}%`
        bar.classList.toggle('bg-amber-500', over > 0)
        bar.classList.toggle('bg-blue-600', over === 0)
      }
      const used = element.querySelector('[data-usage-used]')
      if (used) used.textContent = row.format(row.used)
      const included = element.querySelector('[data-usage-included]')
      if (included) included.textContent = row.format(row.included)
      const includedWrap = element.querySelector<HTMLElement>('[data-usage-included-wrap]')
      if (includedWrap) includedWrap.hidden = !plan
      const overLine = element.querySelector<HTMLElement>('[data-usage-over]')
      if (overLine) overLine.hidden = over <= 0
      const overValue = element.querySelector('[data-usage-over-value]')
      if (overValue) overValue.textContent = `+${row.format(over)}`
    }
  }

  function syncBillingFromPage() {
    const pageYearly = document.getElementById('yearly')
    const yearly = pageYearly instanceof HTMLInputElement ? pageYearly.checked : true
    all<HTMLInputElement>('[data-pricing-calculator-billing]').forEach((input) => (input.checked = input.value === (yearly ? 'yearly' : 'monthly')))
  }

  function openModal(options?: { creditsOnly?: boolean }) {
    userPickedPlan = !!options?.creditsOnly
    if (options?.creditsOnly) checkPlan('credits')
    syncBillingFromPage()
    if (!modal.open) {
      modal.showModal()
      document.body.style.overflow = 'hidden'
    }
    update()
  }

  function closeModal() {
    if (modal.open) modal.close()
  }

  document.querySelector('[data-pricing-calculator-open]')?.addEventListener('click', (event) => {
    event.preventDefault()
    openModal()
  })
  document.querySelector('[data-pricing-calculator-open-credits]')?.addEventListener('click', (event) => {
    event.preventDefault()
    openModal({ creditsOnly: true })
  })
  all('[data-pricing-calculator-close]').forEach((button) =>
    button.addEventListener('click', (event) => {
      event.preventDefault()
      closeModal()
    }),
  )
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal()
  })
  modal.addEventListener('close', () => {
    document.body.style.overflow = ''
  })
  modal.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeModal()
  })

  all<HTMLInputElement>('[data-pricing-calculator-plan]').forEach((input) =>
    input.addEventListener('change', () => {
      userPickedPlan = true
      update()
    }),
  )
  all<HTMLInputElement>('[data-pricing-calculator-billing], [data-pricing-calculator-platforms], [data-pricing-calculator-build-profile]').forEach((input) =>
    input.addEventListener('change', update),
  )
  onCurrencyChange(() => {
    ;({ plans, steps } = localized(data))
    update()
  })

  update()

  const openFromHash = () => {
    if (window.location.hash === '#calculator') openModal()
    if (window.location.hash === '#calculator-credits') openModal({ creditsOnly: true })
  }
  openFromHash()
  window.addEventListener('hashchange', openFromHash)
}
