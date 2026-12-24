import { describe, expect, it } from 'bun:test'
import { ANDROID_BUILD_TIME_MULTIPLIER, IOS_BUILD_TIME_MULTIPLIER } from './nativeBuildAllowance'
import { creditsCost, deriveUsage, type CreditStep, type PricingPlan } from './pricingCalculator'

const steps: CreditStep[] = [{ type: 'build_time', step_min: 0, step_max: 6000, price_per_unit: 0.08, unit_factor: 60 }]
const solo: PricingPlan = { id: 'solo', name: 'Solo', mau: 2000, buildSeconds: 3600, price_m: 14, price_y: 140 }

describe('pricing calculator build time', () => {
  it('weights Android 1x, iOS 2x, and iOS + Android 3x across apps, builds, and minutes', () => {
    expect(deriveUsage(1000, { apps: 2, platforms: ANDROID_BUILD_TIME_MULTIPLIER, buildsPerMonth: 4, minutesPerBuild: 6 }).buildSeconds).toBe(48 * 60)
    expect(deriveUsage(1000, { apps: 2, platforms: IOS_BUILD_TIME_MULTIPLIER, buildsPerMonth: 4, minutesPerBuild: 6 }).buildSeconds).toBe(96 * 60)
    expect(
      deriveUsage(1000, {
        apps: 2,
        platforms: ANDROID_BUILD_TIME_MULTIPLIER + IOS_BUILD_TIME_MULTIPLIER,
        buildsPerMonth: 4,
        minutesPerBuild: 6,
      }).buildSeconds,
    ).toBe(144 * 60)
  })

  it('bills only billable build minutes above the plan for iOS and iOS + Android', () => {
    const iosUsage = deriveUsage(1000, { apps: 1, platforms: IOS_BUILD_TIME_MULTIPLIER, buildsPerMonth: 4, minutesPerBuild: 10 })
    expect(creditsCost(steps, iosUsage, solo)).toBeCloseTo(20 * 0.08)

    const bothUsage = deriveUsage(1000, {
      apps: 1,
      platforms: ANDROID_BUILD_TIME_MULTIPLIER + IOS_BUILD_TIME_MULTIPLIER,
      buildsPerMonth: 4,
      minutesPerBuild: 10,
    })
    expect(creditsCost(steps, bothUsage, solo)).toBeCloseTo(60 * 0.08)
  })
})
