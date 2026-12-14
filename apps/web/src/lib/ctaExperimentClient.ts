import { EXP_EXPOSED_STORAGE_KEY, readExposedExperimentsMap } from './conversionExperiments'
import {
  CTA_EXP_ROUND_META,
  CTA_EXP_STATUS_META,
  CTA_EXP_TRACKING_FLAG,
  CTA_EXP_VARIANT_META,
  DEFAULT_CTA_ROUND_CONFIG,
  findCtaVariant,
  isValidCtaRoundId,
  isValidCtaVariantId,
  type CtaVariant,
} from './ctaExperimentConfig'

function readMeta(name: string): string | null {
  return document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null
}

function applyVariantToDom(variant: CtaVariant): void {
  if (variant.id === 'control') return
  const slotMap: Record<string, string | undefined> = {
    'signup-primary': variant.primaryLabel,
    'nav-primary': variant.navLabel,
    'pricing-primary': variant.pricingLabel,
    'register-submit': variant.registerLabel,
    'signup-note': variant.note,
  }
  for (const [slot, text] of Object.entries(slotMap)) {
    if (!text) continue
    document.querySelectorAll(`[data-cta-exp-slot="${slot}"]`).forEach((el) => {
      el.textContent = text
    })
  }
  if (variant.style && variant.style !== 'default') {
    document.querySelectorAll<HTMLElement>('[data-cta-exp-button="signup"], [data-cta-exp-button="nav"]').forEach((el) => {
      el.dataset.ctaExpStyle = variant.style!
    })
  }
}

function persistCtaExposure(roundId: string, variantId: string): void {
  try {
    const current = readExposedExperimentsMap()
    current.cta = `${roundId}:${variantId}`
    window.localStorage?.setItem(EXP_EXPOSED_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Storage unavailable (private browsing / sandbox)
  }
}

export function clearCtaExposure(): void {
  try {
    const current = readExposedExperimentsMap()
    if (!current.cta) return
    delete current.cta
    if (Object.keys(current).length === 0) {
      window.localStorage?.removeItem(EXP_EXPOSED_STORAGE_KEY)
    } else {
      window.localStorage?.setItem(EXP_EXPOSED_STORAGE_KEY, JSON.stringify(current))
    }
  } catch {
    // Storage unavailable (private browsing / sandbox)
  }
}

export function extractVisibleCtaText(button: HTMLElement): string | undefined {
  const slotText = button.querySelector('[data-cta-exp-slot]')?.textContent?.trim()
  if (slotText) return slotText.slice(0, 80)
  const trialText = button.querySelector('[data-trial-copy]')?.textContent?.trim()
  if (trialText) return trialText.slice(0, 80)
  const fallback = button.textContent?.trim()
  return fallback ? fallback.slice(0, 80) : undefined
}

export function initCtaExperimentClient(isDev = import.meta.env.DEV): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  // Never attribute or run for paid-ad direct / trial_card visitors; clear any prior organic CTA exposure.
  if (document.documentElement.dataset.offer) {
    clearCtaExposure()
    return
  }

  let roundId = readMeta(CTA_EXP_ROUND_META)
  let variantId = readMeta(CTA_EXP_VARIANT_META)

  // Local Astro dev fallback only: production overrides stay strictly in the Worker after eligibility/enabled checks.
  if (isDev && (!roundId || !variantId)) {
    try {
      const override = new URLSearchParams(window.location.search).get('cta_override')
      const localVariant = findCtaVariant(DEFAULT_CTA_ROUND_CONFIG, override)
      if (localVariant) {
        roundId = DEFAULT_CTA_ROUND_CONFIG.roundId
        variantId = localVariant.id
        applyVariantToDom(localVariant)
      }
    } catch {
      return
    }
  }

  if (!isValidCtaRoundId(roundId) || !isValidCtaVariantId(variantId)) {
    // Preserve prior organic exposure when the Worker transiently failed closed; still clear when disabled/localized.
    if (readMeta(CTA_EXP_STATUS_META) !== 'unavailable') {
      clearCtaExposure()
    }
    return
  }

  persistCtaExposure(roundId, variantId)

  const activeRound = roundId
  const activeVariant = variantId

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element | null
      const button = target?.closest?.('[data-cta-exp-button]') as HTMLElement | null
      if (!button) return
      try {
        const ph = (window as unknown as { posthog?: { capture?: (event: string, props: Record<string, unknown>) => void } }).posthog
        ph?.capture?.('cta_experiment_click', {
          $feature_flag: CTA_EXP_TRACKING_FLAG,
          cta_exp_round: activeRound,
          cta_exp_variant: activeVariant,
          cta_slot: button.dataset.ctaExpButton ?? 'unknown',
          cta_id: button.id || undefined,
          cta_text: extractVisibleCtaText(button),
          page_path: window.location.pathname,
        })
      } catch {
        // Never block navigation on analytics errors
      }
    },
    { passive: true },
  )
}
