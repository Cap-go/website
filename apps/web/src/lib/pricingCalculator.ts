export type PricingPlan = {
  id: string
  name: string
  mau: number
  // Included native build time, in seconds.
  buildSeconds: number
  price_m: number
  price_y: number
}

export type PricingUsage = {
  mau: number
  buildSeconds: number
}

export type BuildInput = {
  apps: number
  // Billable platform weight: 1 for Android (1x), 2 for iOS (2x), 3 for iOS + Android (1x + 2x).
  platforms: number
  buildsPerMonth: number
  minutesPerBuild: number
}

export type CreditStep = {
  step_min: number
  step_max: number
  price_per_unit: number
  type: string
  unit_factor: number
}

export type CostEstimate = {
  plan: PricingPlan | null
  planMonthly: number
  creditsMonthly: number
  totalMonthly: number
}

// Billable platform weights reflect the shared pool: Android bills 1x, iOS bills 2x, and iOS + Android bills 3x.
export function deriveUsage(mau: number, build: BuildInput): PricingUsage {
  return {
    mau,
    buildSeconds: build.apps * build.platforms * build.buildsPerMonth * build.minutesPerBuild * 60,
  }
}

export function getOverageUsage(usage: PricingUsage, plan: PricingPlan): PricingUsage {
  return {
    mau: Math.max(0, usage.mau - plan.mau),
    buildSeconds: Math.max(0, usage.buildSeconds - plan.buildSeconds),
  }
}

export function getPlanMonthlyPrice(plan: PricingPlan, yearly: boolean) {
  return yearly ? plan.price_y / 12 : plan.price_m
}

export function getPlanBillingPrice(plan: PricingPlan, yearly: boolean) {
  return yearly ? plan.price_y : plan.price_m
}

// Mirrors priceCreditTiers in the Capgo backend (utils/credits.ts): tiers follow
// total usage, so `value` is priced on the slice [included, included + value).
// Usage past every tier is billed at the highest tier.
export function priceCreditTiers(steps: CreditStep[], value: number, included = 0) {
  if (!Number.isFinite(value) || value <= 0) return 0

  const sorted = [...steps].sort((a, b) => a.step_min - b.step_min)
  const start = Math.max(Number.isFinite(included) ? included : 0, 0)
  const end = start + value
  let covered = 0
  let cost = 0
  const unitCost = (step: CreditStep, raw: number) => Math.ceil(raw / Math.max(step.unit_factor || 1, 1)) * step.price_per_unit

  for (const step of sorted) {
    const slice = Math.min(end, step.step_max) - Math.max(start, step.step_min)
    if (slice <= 0) continue
    cost += unitCost(step, slice)
    covered += slice
  }

  const highest = sorted.at(-1)
  if (covered < value && highest) cost += unitCost(highest, value - covered)
  return cost
}

// Monthly credits for the usage above the plan (or all usage without a plan).
export function creditsCost(steps: CreditStep[], usage: PricingUsage, plan: PricingPlan | null) {
  const billable = plan ? getOverageUsage(usage, plan) : usage
  const ofType = (type: string) => steps.filter((step) => step.type === type)
  return priceCreditTiers(ofType('mau'), billable.mau, plan?.mau ?? 0) + priceCreditTiers(ofType('build_time'), billable.buildSeconds, plan?.buildSeconds ?? 0)
}

export function estimateCost(steps: CreditStep[], usage: PricingUsage, plan: PricingPlan | null, yearly: boolean): CostEstimate {
  const planMonthly = plan ? getPlanMonthlyPrice(plan, yearly) : 0
  const creditsMonthly = creditsCost(steps, usage, plan)
  return { plan, planMonthly, creditsMonthly, totalMonthly: planMonthly + creditsMonthly }
}

// Cheapest plan once overage credits are counted, so a smaller plan plus a few
// credits wins over jumping to the next tier.
export function recommendPlan(plans: PricingPlan[], steps: CreditStep[], usage: PricingUsage, yearly: boolean): PricingPlan {
  const sorted = [...plans].sort((a, b) => getPlanMonthlyPrice(a, yearly) - getPlanMonthlyPrice(b, yearly))
  // Without credit tiers overage looks free: fall back to the smallest plan that fits.
  if (!steps.length) {
    return sorted.find((plan) => usage.mau <= plan.mau && usage.buildSeconds <= plan.buildSeconds) ?? sorted[sorted.length - 1]
  }
  let best = sorted[0]
  let bestTotal = Number.POSITIVE_INFINITY
  for (const plan of sorted) {
    const { totalMonthly } = estimateCost(steps, usage, plan, yearly)
    if (totalMonthly < bestTotal - 0.005) {
      best = plan
      bestTotal = totalMonthly
    }
  }
  return best
}

// Below this many monthly active users, pay as you go credits are the best fit.
export const PAY_AS_YOU_GO_MAU_THRESHOLD = 500

// Best fit for the calculator: null means pay as you go (credits, no plan).
export function recommendOption(plans: PricingPlan[], steps: CreditStep[], usage: PricingUsage, yearly: boolean): PricingPlan | null {
  if (!plans.length) return null
  const plan = recommendPlan(plans, steps, usage, yearly)
  if (usage.mau >= PAY_AS_YOU_GO_MAU_THRESHOLD) return plan
  // Few MAU but heavy builds: a plan can still be cheaper than credits alone.
  return estimateCost(steps, usage, plan, yearly).totalMonthly < estimateCost(steps, usage, null, yearly).totalMonthly ? plan : null
}

// Usage bar state: without a plan (pay as you go) nothing is over a quota,
// usage is simply billed as credits and shown with neutral styling.
export function usageRowState(used: number, included: number, hasPlan: boolean) {
  if (!hasPlan) return { over: 0, fill: used > 0 ? 100 : 0 }
  const over = Math.max(0, used - included)
  const fill = included > 0 ? Math.min(100, (used / included) * 100) : used > 0 ? 100 : 0
  return { over, fill }
}
