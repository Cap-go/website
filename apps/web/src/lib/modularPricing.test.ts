import { describe, expect, test } from 'bun:test'
import {
  buildModularAnalyticsPayload,
  buildModularRegisterUrl,
  calculateModularPricing,
  ENTERPRISE_ALL_IN_BUNDLE,
  hasDemoRecommendedAddon,
  MODULAR_ADDONS,
  MODULAR_USAGE_SCALES,
  parsePricingExpOverride,
  SECURITY_DELIVERY_BUNDLE,
} from './modularPricing'

describe('modularPricing catalog & calculator', () => {
  test('matches Capgo usage tier prices and yearly 2-months-free discounts', () => {
    expect(MODULAR_USAGE_SCALES.map((s) => [s.id, s.monthlyPrice, s.yearlyPrice])).toEqual([
      ['payg', 0, 0],
      ['starter', 14, 140],
      ['growth', 39, 396],
      ['scale', 99, 998],
      ['hyper', 249, 2490],
    ])
    expect(MODULAR_ADDONS).toHaveLength(8)
    expect(MODULAR_ADDONS.map((a) => [a.id, a.monthlyPrice])).toEqual([
      ['custom_domain', 19],
      ['device_channels', 19],
      ['serving_regions', 29],
      ['build_speed', 29],
      ['sso_rbac_audit', 99],
      ['compliance_legal', 99],
      ['managed_byoc', 149],
      ['sla_slack_selfhost', 249],
    ])
  })

  test('computes a-la-carte total without triggering bundles when cheaper', () => {
    const monthly = calculateModularPricing('starter', ['custom_domain', 'serving_regions'], 'monthly')
    expect(monthly.activeBundle).toBeNull()
    expect(monthly.addonsAlaCarteMonthlyUsd).toBe(48)
    expect(monthly.addonsEffectiveMonthlyUsd).toBe(48)
    expect(monthly.bundleSavingsMonthlyUsd).toBe(0)
    expect(monthly.totalMonthlyUsd).toBe(62)
    expect(monthly.displayTotalPerMonthUsd).toBe(62)
    expect(monthly.demoRecommended).toBe(false)

    // Yearly billing applies 2 months free (10x monthly) on add-ons + exact plan yearly price
    const yearly = calculateModularPricing('starter', ['custom_domain', 'serving_regions'], 'yearly')
    expect(yearly.scaleAnnualUsd).toBe(140)
    expect(yearly.addonsEffectiveAnnualUsd).toBe(480)
    expect(yearly.totalAnnualUsd).toBe(620)
    expect(yearly.displayTotalPerMonthUsd).toBe(52)
  })

  test('auto-applies Security & Delivery Bundle (+$149/mo) whenever Security & Delivery a-la-carte exceeds $149', () => {
    // SSO ($99) + Compliance ($99) = $198 > $149 -> saves $49/mo and unlocks all 6 Security & Delivery modules
    const res = calculateModularPricing('starter', ['sso_rbac_audit', 'compliance_legal'], 'monthly')
    expect(res.activeBundle?.id).toBe(SECURITY_DELIVERY_BUNDLE.id)
    expect(res.addonsAlaCarteMonthlyUsd).toBe(198)
    expect(res.addonsEffectiveMonthlyUsd).toBe(149)
    expect(res.bundleSavingsMonthlyUsd).toBe(49)
    expect(res.totalMonthlyUsd).toBe(163)
    expect(res.standaloneAddons).toEqual([])
    expect(res.bonusIncludedAddons.map((a) => a.id)).toEqual(['custom_domain', 'device_channels', 'serving_regions', 'build_speed'])
    expect(res.demoRecommended).toBe(true)

    // Security & Delivery Bundle ($149) + Managed BYOC ($149) = $298 (< $399 Enterprise All-In)
    const withByoc = calculateModularPricing('growth', ['sso_rbac_audit', 'compliance_legal', 'managed_byoc'], 'monthly')
    expect(withByoc.activeBundle?.id).toBe(SECURITY_DELIVERY_BUNDLE.id)
    expect(withByoc.addonsAlaCarteMonthlyUsd).toBe(347)
    expect(withByoc.addonsEffectiveMonthlyUsd).toBe(298)
    expect(withByoc.bundleSavingsMonthlyUsd).toBe(49)
    expect(withByoc.standaloneAddons.map((a) => a.id)).toEqual(['managed_byoc'])
    expect(withByoc.totalMonthlyUsd).toBe(337)
  })

  test('auto-applies Enterprise All-In Bundle (+$399/mo) whenever it beats a-la-carte and Security & Delivery Bundle', () => {
    // Managed BYOC ($149) + SLA ($249) = $398 (< $399 -> stays a-la-carte)
    const justBelow = calculateModularPricing('scale', ['managed_byoc', 'sla_slack_selfhost'], 'monthly')
    expect(justBelow.activeBundle).toBeNull()
    expect(justBelow.addonsEffectiveMonthlyUsd).toBe(398)
    expect(justBelow.bundleSavingsMonthlyUsd).toBe(0)

    // Adding Custom Domain ($19) pushes a-la-carte to $417 -> Enterprise All-In ($399) saves $18/mo and includes all 8 modules
    const crossed = calculateModularPricing('scale', ['managed_byoc', 'sla_slack_selfhost', 'custom_domain'], 'monthly')
    expect(crossed.activeBundle?.id).toBe(ENTERPRISE_ALL_IN_BUNDLE.id)
    expect(crossed.addonsAlaCarteMonthlyUsd).toBe(417)
    expect(crossed.addonsEffectiveMonthlyUsd).toBe(399)
    expect(crossed.bundleSavingsMonthlyUsd).toBe(18)
    expect(crossed.totalMonthlyUsd).toBe(498)
    expect(crossed.standaloneAddons).toEqual([])
    expect(crossed.bonusIncludedAddons).toHaveLength(5)

    // All 8 modules selected ($692 a-la-carte -> $399 Enterprise All-In, saving $293/mo)
    const allEight = calculateModularPricing(
      'hyper',
      MODULAR_ADDONS.map((a) => a.id),
      'yearly',
    )
    expect(allEight.activeBundle?.id).toBe(ENTERPRISE_ALL_IN_BUNDLE.id)
    expect(allEight.addonsAlaCarteMonthlyUsd).toBe(692)
    expect(allEight.addonsEffectiveMonthlyUsd).toBe(399)
    expect(allEight.bundleSavingsMonthlyUsd).toBe(293)
    expect(allEight.totalAnnualUsd).toBe(2490 + 3990)
    expect(allEight.displayTotalPerMonthUsd).toBe(Math.round((2490 + 3990) / 12))
    expect(allEight.bonusIncludedAddons).toEqual([])
  })

  test('detects demo-recommended enterprise modules accurately', () => {
    expect(hasDemoRecommendedAddon([])).toBe(false)
    expect(hasDemoRecommendedAddon(['custom_domain', 'device_channels', 'serving_regions', 'build_speed', 'sso_rbac_audit'])).toBe(false)
    expect(hasDemoRecommendedAddon(['compliance_legal'])).toBe(true)
    expect(hasDemoRecommendedAddon(['managed_byoc'])).toBe(true)
    expect(hasDemoRecommendedAddon(['sla_slack_selfhost'])).toBe(true)
  })

  test('builds register URLs with canonical sorted addons and preserves locale paths', () => {
    expect(buildModularRegisterUrl('/register/', 'starter', [])).toBe('/register/?pricing_exp=modular_pricing&scale=starter')
    expect(buildModularRegisterUrl('/register/', 'growth', ['sso_rbac_audit', 'custom_domain', 'custom_domain'])).toBe(
      '/register/?pricing_exp=modular_pricing&scale=growth&addons=custom_domain%2Csso_rbac_audit',
    )
    expect(buildModularRegisterUrl('/fr/register/', 'payg', ['managed_byoc'])).toBe(
      '/fr/register/?pricing_exp=modular_pricing&scale=payg&addons=managed_byoc',
    )
  })

  test('parses pricing_exp query override strictly', () => {
    expect(parsePricingExpOverride('?pricing_exp=modular_pricing')).toBe('modular_pricing')
    expect(parsePricingExpOverride('?pricing_exp=control')).toBe('control')
    expect(parsePricingExpOverride('?pricing_exp=invalid')).toBeUndefined()
    expect(parsePricingExpOverride('')).toBeUndefined()
  })

  test('builds analytics payloads cleanly', () => {
    const payload = buildModularAnalyticsPayload('starter', ['sso_rbac_audit', 'compliance_legal'], 'monthly')
    expect(payload).toEqual({
      pricing_exp: 'modular_pricing',
      scale_id: 'starter',
      billing_period: 'monthly',
      selected_addons: 'sso_rbac_audit,compliance_legal',
      selected_addon_count: 2,
      active_bundle: 'security_delivery',
      estimated_monthly_usd: 163,
      estimated_annual_usd: 1630,
      bundle_savings_monthly_usd: 49,
    })
  })
})
