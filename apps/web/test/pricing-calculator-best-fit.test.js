import { expect, test } from 'bun:test'
import credits from '../src/data/capgo-credits.json'
import plansData from '../src/data/capgo-plans.json'
import { creditsCost, deriveUsage, estimateCost, recommendOption, usageRowState } from '../src/lib/pricingCalculator.ts'

const plans = plansData
  .filter((plan) => plan.name !== 'Free')
  .map((plan) => ({
    id: plan.id,
    name: plan.name,
    mau: plan.mau || 0,
    buildSeconds: plan.build_time_unit || 0,
    price_m: plan.price_m || 0,
    price_y: plan.price_y || 0,
  }))
const steps = credits.filter((step) => ['mau', 'build_time'].includes(step.type))
const noBuilds = { apps: 0, platforms: 3, buildsPerMonth: 0, minutesPerBuild: 6 }
const fewBuilds = { apps: 1, platforms: 1, buildsPerMonth: 1, minutesPerBuild: 5 }

test('100 MAU and a few builds picks pay as you go with the credits estimate', () => {
  const usage = deriveUsage(100, fewBuilds)
  expect(recommendOption(plans, steps, usage, false)).toBeNull()
  const estimate = estimateCost(steps, usage, null, false)
  expect(estimate.planMonthly).toBe(0)
  expect(estimate.totalMonthly).toBe(creditsCost(steps, usage, null))
  expect(estimate.totalMonthly).toBeGreaterThan(0)
})

test('499 MAU still picks pay as you go', () => {
  expect(recommendOption(plans, steps, deriveUsage(499, noBuilds), false)).toBeNull()
  expect(recommendOption(plans, steps, deriveUsage(499, noBuilds), true)).toBeNull()
})

test('500 MAU keeps the normal plan pick (Solo)', () => {
  expect(recommendOption(plans, steps, deriveUsage(500, noBuilds), false)?.name).toBe('Solo')
})

test('few MAU but heavy builds picks a plan when it beats pay as you go', () => {
  const usage = deriveUsage(0, { apps: 50, platforms: 3, buildsPerMonth: 100, minutesPerBuild: 15 })
  const generousPlans = plans.map((plan) => (plan.name === 'Enterprise' ? { ...plan, buildSeconds: 1200000 } : plan))
  const plan = recommendOption(generousPlans, steps, usage, false)
  expect(plan).not.toBeNull()
  expect(estimateCost(steps, usage, plan, false).totalMonthly).toBeLessThan(estimateCost(steps, usage, null, false).totalMonthly)
})

test('0 MAU and heavy builds picks pay as you go with current plan build allowances', () => {
  const usage = deriveUsage(0, { apps: 50, platforms: 3, buildsPerMonth: 100, minutesPerBuild: 15 })
  expect(recommendOption(plans, steps, usage, false)).toBeNull()
})

test('build minutes past the plan quota are billed with 1x Android / 2x iOS weights', () => {
  const solo = plans.find((plan) => plan.name === 'Solo')
  const androidWithin = deriveUsage(500, { apps: 1, platforms: 1, buildsPerMonth: 10, minutesPerBuild: 6 })
  const iosOver = deriveUsage(500, { apps: 1, platforms: 2, buildsPerMonth: 10, minutesPerBuild: 6 })
  const bothOver = deriveUsage(500, { apps: 1, platforms: 3, buildsPerMonth: 10, minutesPerBuild: 6 })
  expect(creditsCost(steps, androidWithin, solo)).toBe(0)
  expect(creditsCost(steps, iosOver, solo)).toBeGreaterThan(0)
  expect(creditsCost(steps, bothOver, solo)).toBeGreaterThan(creditsCost(steps, iosOver, solo))
})

test('pay as you go usage rows are never over a plan quota', () => {
  const usage = deriveUsage(100, fewBuilds)
  for (const used of [usage.mau, usage.buildSeconds]) {
    expect(usageRowState(used, 0, false).over).toBe(0)
  }
})

test('plan usage rows still report overage', () => {
  expect(usageRowState(1500, 1000, true)).toEqual({ over: 500, fill: 100 })
  expect(usageRowState(500, 1000, true)).toEqual({ over: 0, fill: 50 })
})
