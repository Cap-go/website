import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import {
  calculateModularPricing,
  ENTERPRISE_ALL_IN_BUNDLE,
  MODULAR_ADDONS,
  SECURITY_DELIVERY_BUNDLE,
  type ModularAddonId,
  type ModularBundleId,
} from '../src/lib/modularPricing'

interface ContractAddon {
  canonicalId: string
  consoleKey: string
  websiteId: ModularAddonId
  monthlyUsd: number
  yearlyUsd: number
  inSecurityDeliveryBundle: boolean
}

interface ContractBundle {
  consoleKey: string
  websiteId: ModularBundleId
  monthlyUsd: number
  yearlyUsd: number
  coveredCanonicalIds: string[]
}

interface ContractSpotCheck {
  addons: string[]
  rawMonthlyUsd: number
  finalMonthlyUsd: number
  rawYearlyUsd: number
  finalYearlyUsd: number
  appliedBundle: 'security_delivery' | 'enterprise_all_in' | null
  savingsMonthlyUsd: number
  savingsYearlyUsd: number
  standaloneAddons: string[]
  bonusIncludedAddons: string[]
}

interface PricingContract {
  version: number
  yearlyMultiplier: number
  addons: ContractAddon[]
  bundles: Record<'security_delivery' | 'enterprise_all_in', ContractBundle>
  expectedQuotesSha256: string
  spotChecks: ContractSpotCheck[]
}

const contract = JSON.parse(
  readFileSync(new URL('./fixtures/modular-addons-pricing-contract.json', import.meta.url), 'utf8'),
) as PricingContract

const websiteToCanonical = new Map(contract.addons.map((addon) => [addon.websiteId, addon.canonicalId]))
const canonicalToWebsite = new Map(contract.addons.map((addon) => [addon.canonicalId, addon.websiteId]))
const bundleWebsiteToCanonical = new Map(
  Object.entries(contract.bundles).map(([canonicalId, bundle]) => [bundle.websiteId, canonicalId as 'security_delivery' | 'enterprise_all_in']),
)

describe('modular-addons-pricing-contract parity', () => {
  test('catalog and bundle definitions match the shared contract', () => {
    expect(contract.version).toBe(1)
    expect(MODULAR_ADDONS).toHaveLength(contract.addons.length)
    expect(
      MODULAR_ADDONS.map((addon) => ({
        websiteId: addon.id,
        monthlyUsd: addon.monthlyPrice,
        yearlyUsd: addon.monthlyPrice * contract.yearlyMultiplier,
        inSecurityDeliveryBundle: addon.inSecurityDeliveryBundle,
      })),
    ).toEqual(
      contract.addons.map((addon) => ({
        websiteId: addon.websiteId,
        monthlyUsd: addon.monthlyUsd,
        yearlyUsd: addon.yearlyUsd,
        inSecurityDeliveryBundle: addon.inSecurityDeliveryBundle,
      })),
    )

    expect(SECURITY_DELIVERY_BUNDLE.id).toBe(contract.bundles.security_delivery.websiteId)
    expect(SECURITY_DELIVERY_BUNDLE.monthlyPrice).toBe(contract.bundles.security_delivery.monthlyUsd)
    expect(SECURITY_DELIVERY_BUNDLE.includedAddonIds.map((id) => websiteToCanonical.get(id))).toEqual(
      contract.bundles.security_delivery.coveredCanonicalIds,
    )
    expect(SECURITY_DELIVERY_BUNDLE.includedAddonIds).not.toContain('build_speed')

    expect(ENTERPRISE_ALL_IN_BUNDLE.id).toBe(contract.bundles.enterprise_all_in.websiteId)
    expect(ENTERPRISE_ALL_IN_BUNDLE.monthlyPrice).toBe(contract.bundles.enterprise_all_in.monthlyUsd)
    expect(ENTERPRISE_ALL_IN_BUNDLE.includedAddonIds.map((id) => websiteToCanonical.get(id))).toEqual(
      contract.bundles.enterprise_all_in.coveredCanonicalIds,
    )
  })

  test('matches the canonical SHA-256 digest across all 256 add-on combinations (monthly & yearly)', () => {
    const rows: string[] = []
    const totalMasks = 1 << contract.addons.length
    expect(totalMasks).toBe(256)

    for (let mask = 0; mask < totalMasks; mask++) {
      const websiteIds = contract.addons.filter((_, index) => (mask & (1 << index)) !== 0).map((addon) => addon.websiteId)
      const monthly = calculateModularPricing('payg', websiteIds, 'monthly')
      const yearly = calculateModularPricing('payg', websiteIds, 'yearly')

      const rawMonthlyUsd = monthly.addonsAlaCarteMonthlyUsd
      const finalMonthlyUsd = monthly.addonsEffectiveMonthlyUsd
      const rawYearlyUsd = rawMonthlyUsd * contract.yearlyMultiplier
      const finalYearlyUsd = yearly.addonsEffectiveAnnualUsd
      const appliedBundle = monthly.activeBundle ? (bundleWebsiteToCanonical.get(monthly.activeBundle.id) ?? null) : null
      const savingsMonthlyUsd = monthly.bundleSavingsMonthlyUsd
      const savingsYearlyUsd = Math.max(0, rawYearlyUsd - finalYearlyUsd)
      const standalone = monthly.standaloneAddons.map((addon) => websiteToCanonical.get(addon.id)!)
      const bonus = monthly.bonusIncludedAddons.map((addon) => websiteToCanonical.get(addon.id)!)

      expect(yearly.activeBundle?.id ?? null).toBe(monthly.activeBundle?.id ?? null)
      expect(yearly.addonsAlaCarteMonthlyUsd).toBe(rawMonthlyUsd)
      expect(yearly.addonsEffectiveMonthlyUsd).toBe(finalMonthlyUsd)
      expect(finalYearlyUsd).toBe(finalMonthlyUsd * contract.yearlyMultiplier)
      expect(yearly.bundleSavingsMonthlyUsd).toBe(savingsMonthlyUsd)
      expect(yearly.standaloneAddons.map((addon) => addon.id)).toEqual(monthly.standaloneAddons.map((addon) => addon.id))
      expect(yearly.bonusIncludedAddons.map((addon) => addon.id)).toEqual(monthly.bonusIncludedAddons.map((addon) => addon.id))

      const withStarter = calculateModularPricing('starter', websiteIds, 'yearly')
      expect(withStarter.totalMonthlyUsd).toBe(14 + finalMonthlyUsd)
      expect(withStarter.totalAnnualUsd).toBe(140 + finalYearlyUsd)

      rows.push(
        `${mask}|${rawMonthlyUsd}|${finalMonthlyUsd}|${rawYearlyUsd}|${finalYearlyUsd}|${appliedBundle ?? 'none'}|${savingsMonthlyUsd}|${savingsYearlyUsd}|${standalone.join(',')}|${bonus.join(',')}`,
      )
    }

    const digest = createHash('sha256').update(rows.join('\n')).digest('hex')
    expect(digest).toBe(contract.expectedQuotesSha256)
  })

  test('matches every explicit spot-check scenario in the contract', () => {
    for (const check of contract.spotChecks) {
      const websiteIds = check.addons.map((id) => canonicalToWebsite.get(id)!)
      const monthly = calculateModularPricing('payg', websiteIds, 'monthly')
      const yearly = calculateModularPricing('payg', websiteIds, 'yearly')
      const rawYearlyUsd = monthly.addonsAlaCarteMonthlyUsd * contract.yearlyMultiplier
      const finalYearlyUsd = yearly.addonsEffectiveAnnualUsd

      expect({
        addons: check.addons,
        rawMonthlyUsd: monthly.addonsAlaCarteMonthlyUsd,
        finalMonthlyUsd: monthly.addonsEffectiveMonthlyUsd,
        rawYearlyUsd,
        finalYearlyUsd,
        appliedBundle: monthly.activeBundle ? (bundleWebsiteToCanonical.get(monthly.activeBundle.id) ?? null) : null,
        savingsMonthlyUsd: monthly.bundleSavingsMonthlyUsd,
        savingsYearlyUsd: Math.max(0, rawYearlyUsd - finalYearlyUsd),
        standaloneAddons: monthly.standaloneAddons.map((addon) => websiteToCanonical.get(addon.id)!),
        bonusIncludedAddons: monthly.bonusIncludedAddons.map((addon) => websiteToCanonical.get(addon.id)!),
      }).toEqual(check)
    }
  })
})
