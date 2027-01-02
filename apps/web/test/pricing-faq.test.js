import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import m from '../../shared/copy/messages.ts'
import { resolveTranslationContext } from '../../shared/copy/translationContextLookup.ts'
import { buildPricingFaqLdJsonQuestions, buildPricingFaqSections } from '../src/lib/pricingFaqContent.ts'
import {
  FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE,
  FORBIDDEN_REFUND_GUARANTEE_EN,
  translatedTextAdvertisesRefundGuaranteeMarketing,
} from './forbidden-refund-guarantee-patterns.js'

function englishMessageCatalogValue(messages, key) {
  const anchor = messages.indexOf(`${key}:`)
  expect(anchor, key).toBeGreaterThanOrEqual(0)
  const after = messages.slice(anchor + key.length + 1).trimStart()
  const quote = after[0]
  expect(quote === "'" || quote === '"', key).toBe(true)
  let i = 1
  let value = ''
  while (i < after.length) {
    const char = after[i]
    if (char === '\\') {
      value += after[i + 1]
      i += 2
      continue
    }
    if (char === quote) return value
    value += char
    i += 1
  }
  expect(false, `${key} message value not terminated`).toBe(true)
}

const testUrls = {
  docsMauUrl: 'https://capgo.app/docs/faq/#what-counts-as-a-mau-for-capgo',
  docsNativeBuildsUrl: 'https://capgo.app/docs/live-updates/testing-native-builds-without-live-updates/',
  docsIosFreeInstallUrl: 'https://capgo.app/docs/builder/ios/#test-on-your-iphone-with-a-free-apple-id',
  docsBundlesUrl: 'https://capgo.app/docs/webapp/bundles/',
  docsAvailabilityUrl: 'https://capgo.app/docs/capgo-availability/',
}

test('pricing FAQ JSON-LD questions match the visible FAQ item count', () => {
  const sections = buildPricingFaqSections('en', testUrls)
  const visibleCount = sections.reduce((total, section) => total + section.items.length, 0)
  const ldJsonQuestions = buildPricingFaqLdJsonQuestions('en', testUrls)

  expect(ldJsonQuestions).toHaveLength(visibleCount)
  expect(ldJsonQuestions.every((entry) => entry.question.length > 0 && entry.answer.length > 0)).toBe(true)
})

test('pricing FAQ plan change and refund answers match localized copy', () => {
  const questions = buildPricingFaqLdJsonQuestions('en', testUrls)
  const planChange = questions.find((entry) => entry.question === 'Can I change my plan at any time?')
  const refunds = questions.find((entry) => entry.question === 'Do you offer refunds?')

  expect(planChange?.answer).toContain('Upgrades take effect immediately')
  expect(planChange?.answer).toContain('downgrades are applied at the end of your current billing cycle')
  expect(refunds?.answer).toContain('paid subscription fees are non-refundable')
})

test('pricing FAQ explains free Apple ID unsigned iOS builds vs paid Apple Developer account', () => {
  const questions = buildPricingFaqLdJsonQuestions('en', testUrls)
  const appleAccount = questions.find((entry) => entry.question === 'Do I need a paid $99/yr Apple Developer account for iOS builds?')

  expect(appleAccount?.answer).toContain('--ios-distribution unsigned --install')
  expect(appleAccount?.answer).toContain('TestFlight, App Store publishing')
})

test('pricing FAQ says bandwidth is unlimited and never billed', () => {
  const questions = buildPricingFaqLdJsonQuestions('en', testUrls)
  const bandwidth = questions.find((entry) => entry.question === 'Is bandwidth limited or billed?')

  expect(bandwidth?.answer).toContain('Bandwidth is unlimited on every plan')
  expect(questions.some((entry) => /bandwidth limit\b/i.test(entry.question))).toBe(false)
})

test('pricing FAQ covers pause/downgrade, switch to annual, and Appflow CLI migration without duplicates', () => {
  const sections = buildPricingFaqSections('en', testUrls)
  const items = sections.flatMap((section) => section.items)
  const questions = buildPricingFaqLdJsonQuestions('en', testUrls)

  const uniqueQuestions = new Set(items.map((item) => item.question.trim().toLowerCase()))
  expect(uniqueQuestions.size).toBe(items.length)

  const ids = items.map((item) => item.id).filter(Boolean)
  expect(new Set(ids).size).toBe(ids.length)

  const pauseOrDowngrade = questions.find((entry) => entry.question === 'Can I pause or downgrade my subscription instead of canceling?')
  expect(pauseOrDowngrade?.answer).toContain('pause their plan for 1, 2, or 3 months')
  expect(pauseOrDowngrade?.answer).toContain('downgrade to a smaller tier directly from Billing settings')
  expect(pauseOrDowngrade?.answer).toContain('resume early')

  const switchToAnnual = questions.find((entry) => entry.question === 'Can I switch from monthly to annual billing later?')
  expect(switchToAnnual?.answer).toContain('2 months free')
  expect(switchToAnnual?.answer).toContain('automatically prorated')

  const migrateAppflow = questions.find((entry) => entry.question === 'How fast can I migrate from Ionic Appflow?')
  expect(migrateAppflow?.answer).toContain('npx @capgo/cli migrate appflow')
  expect(migrateAppflow?.answer).toContain('CapacitorUpdater')
  expect(migrateAppflow?.answer).not.toContain('`')
})

const DIRECT_OFFER_MESSAGE_KEYS = {
  pricing: [
    'plans_that_scale_with_your_business_direct',
    'pricing_auto_billing_trial_card',
    'pricing_explainer_trial_direct',
    'free_trial_explanation_direct',
    'pricing_faq_trial_support_subtitle_direct',
    'compare_cta_subtitle_direct',
  ],
  nativeBuild: [
    'native_build_v2_comp_try_l_direct',
    'native_build_v2_comp_try_capgo_hook_direct',
    'native_build_builder_pricing_text_direct',
    'direct_offer_guarantee',
    'direct_offer_guarantee_note',
  ],
}

test('forbidden refund-guarantee patterns cover every supported translation locale', () => {
  expect(Object.keys(FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE).sort()).toEqual(['de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh'])
  for (const [locale, pattern] of Object.entries(FORBIDDEN_REFUND_GUARANTEE_BY_LOCALE)) {
    expect(pattern.source.length, locale).toBeGreaterThan(0)
  }
})

test('pricing and native-build direct-offer message keys never advertise a money-back guarantee', () => {
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')
  for (const keys of Object.values(DIRECT_OFFER_MESSAGE_KEYS)) {
    for (const key of keys) {
      const value = englishMessageCatalogValue(messages, key)
      expect(translatedTextAdvertisesRefundGuaranteeMarketing(value, 'en'), key).toBe(false)
    }
  }
})

test('pricing copy never advertises a money-back guarantee and aligns support, SLA, and custom payment across plans', () => {
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')
  const plans = readFileSync(new URL('../src/components/pricing/Plans.astro', import.meta.url), 'utf8')
  const comparePlans = readFileSync(new URL('../src/components/pricing/ComparePlans.astro', import.meta.url), 'utf8')
  const pricingPage = readFileSync(new URL('../src/pages/pricing.astro', import.meta.url), 'utf8')

  // Never promise a money-back guarantee while paid subscription fees are non-refundable
  expect(messages).not.toMatch(/money-back guarantee/i)

  // Pricing page differentiates normal vs card-required trial auto-billing note
  expect(pricingPage).toContain('pricing_auto_billing_trial_card')

  // Support tiers match across plan cards and comparison table (Maker is Discord & email, not plugin bug fixes)
  expect(plans).toContain('m.community_discord_support')
  expect(plans).toContain('m.discord_and_email_support')
  expect(plans).toContain('m.priority_email_and_discord_support')
  expect(plans).toContain('m.dedicated_slack_or_teams_support')
  expect(comparePlans).toContain('m.community_discord_support')
  expect(comparePlans).toContain('m.discord_and_email_support')
  expect(comparePlans).toContain('m.priority_email_and_discord_support')
  expect(comparePlans).toContain('m.dedicated_slack_or_teams_support')

  // Uptime SLA is Enterprise-only and Billing rows match payment & procurement FAQs
  expect(comparePlans).toContain("value: (plan: Database['public']['Tables']['plans']['Row']) => (plan.name === 'Enterprise' ? '99.9%' : false)")
  expect(comparePlans).toContain("value: () => 'All major cards'")
  expect(comparePlans).toContain("value: () => 'EUR, GBP, JPY, MXN, or USD'")
  expect(comparePlans).toContain("value: (plan: Database['public']['Tables']['plans']['Row']) => (plan.name === 'Enterprise' ? 'Included' : 'Optional add-on')")

  // SLA, Support Policy, Return/Refund Policy, PricingExplainer, register, and pricing.md stay aligned
  const slaPage = readFileSync(new URL('../src/pages/sla.astro', import.meta.url), 'utf8')
  const supportPage = readFileSync(new URL('../src/pages/support-policy.astro', import.meta.url), 'utf8')
  const returnPage = readFileSync(new URL('../src/pages/return.astro', import.meta.url), 'utf8')
  const pricingMd = readFileSync(new URL('../src/pages/pricing.md.ts', import.meta.url), 'utf8')
  const registerPage = readFileSync(new URL('../src/pages/register.astro', import.meta.url), 'utf8')
  const pricingExplainer = readFileSync(new URL('../src/components/pricing/PricingExplainer.astro', import.meta.url), 'utf8')

  expect(messages).toMatch(/support_desc: 'The response times below apply to Team and Enterprise customers\./)
  expect(messages).toContain('Only Enterprise includes the 99.9% platform uptime SLA')
  expect(slaPage).not.toContain('m.priority_plus_plan')
  expect(slaPage).toContain('m.team_plan')
  expect(slaPage).toContain('m.pay_as_you_go_plan')
  expect(supportPage).toContain('m.community_discord_support')
  expect(supportPage).toContain('m.dedicated_slack_or_teams_support')
  expect(returnPage).not.toContain('termsfeed.com')
  expect(returnPage).toContain('m.do_you_offer_refunds_answer')
  expect(pricingMd).toContain('up to 2 months free')
  expect(pricingMd).not.toContain('about 20% cheaper')
  expect(registerPage).toMatch(/<p class="mt-1 text-\[13px\] text-slate-400">\s*\{m\.trial_builder_minutes_note/)
  expect(pricingExplainer).not.toContain('trialOnly: true')
  expect(plans).not.toContain("? 'monthly' : null")
})

test('solo pricing distinguishes standard signup from paid-ad trials throughout the page', () => {
  const solo = readFileSync(new URL('../src/pages/solutions/solo-developers.astro', import.meta.url), 'utf8')
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')
  for (const key of ['solutions_solo_highlight', 'solutions_solo_reason2_desc']) {
    expect(solo).toContain(`<OfferText direct={m.direct_offer_guarantee_note({}, { locale })}>{m.${key}({}, { locale })}</OfferText>`)
  }
  expect(messages).toMatch(/solutions_solo_faq1_a:\s*'[^']*Standard signups[^']*without a card[^']*Paid-ad offers require a card[^']*unless you cancel/)
})

test('both bank transfer answers specify yearly billing and supported currencies', () => {
  const items = buildPricingFaqSections('en', testUrls).flatMap((section) => section.items)
  for (const id of ['faq-annual-ach', 'faq-payment-methods']) {
    const answer = items.find((item) => item.id === id)?.answer
    expect(answer).toContain('yearly plans')
    expect(answer).toContain('EUR, GBP, JPY, MXN, or USD')
    expect(answer).toContain('Bank transfers cannot activate a card-required trial')
  }
})

test('Enterprise signup distinguishes self-service card trials from custom billing', () => {
  const markdown = readFileSync(new URL('../src/pages/pricing.md.ts', import.meta.url), 'utf8')
  expect(markdown).toContain('Paid-ad trials are available on Solo, Maker, and Team only.')
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')
  for (const copy of [markdown, messages]) {
    expect(copy).not.toMatch(/(?:every plan|all plans) starts? with a 14-day free trial/i)
  }
})

test('card trial cancellation follows the scheduled billing date', () => {
  const messages = readFileSync(new URL('../../shared/copy/messages.ts', import.meta.url), 'utf8')
  const answers = buildPricingFaqLdJsonQuestions('en', testUrls)
  expect(answers.some(({ answer }) => answer.includes('before the scheduled start date shown in Billing'))).toBe(true)
  expect(messages).not.toMatch(/(?:before|on) day 14\b/i)
})

test('search and ad feed describes both signup paths only on eligible plan rows', async () => {
  const { GET } = await import('../src/pages/openai-product-feed.csv.ts')
  const rows = (await (await GET()).text()).trim().split('\n').slice(1)
  for (const name of ['Solo', 'Maker', 'Team', 'Enterprise']) {
    for (const cadence of ['monthly', 'yearly']) {
      const row = rows.find((line) => line.includes(`Capgo ${name} plan — ${cadence} billing`))
      expect(row).toBeDefined()
      if (name === 'Enterprise') {
        expect(row).not.toContain('free trial')
      } else {
        expect(row).toContain('14-day free trial. Standard signups need no card.')
        expect(row).toContain('start billing automatically when the trial ends unless canceled')
      }
    }
  }
})

test('comparison pricing override replacement handles both comma and conjunction forms for ad offers', () => {
  const comparison = readFileSync(new URL('../src/components/comparison/ComparisonPage.astro', import.meta.url), 'utf8')
  expect(comparison).toContain("override.replace(/(?:,\\s*|\\s+and\\s+)no credit card\\b/i, ' (credit card required)')")
  const samples = ['with a 14-day free trial and no credit card.', '14-day free trial, no credit card.']
  for (const sample of samples) {
    const transformed = sample.replace(/(?:,\s*|\s+and\s+)no credit card\b/i, ' (credit card required)')
    expect(transformed).not.toMatch(/no credit card/i)
    expect(transformed).toContain('14-day free trial (credit card required).')
  }
})

test('pricing surfaces align on iOS & Android coverage and the shared 1x Android / 2x iOS build pool', () => {
  const plans = readFileSync(new URL('../src/components/pricing/Plans.astro', import.meta.url), 'utf8')
  const comparePlans = readFileSync(new URL('../src/components/pricing/ComparePlans.astro', import.meta.url), 'utf8')
  const creditPricing = readFileSync(new URL('../src/components/pricing/CreditPricing.astro', import.meta.url), 'utf8')
  const calculator = readFileSync(new URL('../src/components/pricing/PricingCalculator.astro', import.meta.url), 'utf8')
  const pricingMd = readFileSync(new URL('../src/pages/pricing.md.ts', import.meta.url), 'utf8')

  expect(plans).toContain('nativeBuildAllowanceBreakdown')
  expect(plans).toContain('m.pricing_plan_ios_android')
  expect(plans).toContain('m.pricing_plan_build_shared_pool_note')
  expect(plans).toContain('m.pricing_plan_build_android_amount')
  expect(plans).toContain('m.pricing_plan_build_ios_amount')
  expect(plans).not.toContain('m.pricing_plan_native_build_hours')
  expect(plans).not.toContain('m.pricing_plan_cloud_terminal_minutes')

  expect(comparePlans).toContain('nativeBuildAllowanceBreakdown')
  expect(comparePlans).toContain("value: () => 'iOS & Android'")
  expect(comparePlans).toContain("value: () => 'Shared pool (Android 1x, iOS 2x)'")

  expect(creditPricing).toContain('m.credits_build_time_platform_info')
  expect(calculator).toContain('IOS_BUILD_TIME_MULTIPLIER')
  expect(calculator).toContain('ANDROID_BUILD_TIME_MULTIPLIER')
  expect(calculator).toContain('m.credits_build_time_platform_info')
  expect(pricingMd).toContain('nativeBuildAllowanceBreakdown')
  expect(pricingMd).toContain('Android builds count 1x and iOS builds count 2x')

  expect(m.pricing_native_build_queue_priority_enterprise()).toBe('Highest')
  expect(m.pricing_plan_ios_android()).toBe('iOS & Android')
  expect(m.pricing_plan_build_shared_pool_note()).toContain('iOS uses 2x')
  expect(m.build_time_explanation()).toContain('Android builds count 1x and iOS builds count 2x')
  expect(m.pricing_explainer_build_body()).toContain('Android counts 1x and iOS counts 2x')
  expect(m.credits_build_time_platform_info()).toContain('Android bills 1x and iOS bills 2x')
})

test('translation context lookup prefers more specific /month pricing templates over {suffix} templates', () => {
  expect(resolveTranslationContext('1 build hour/month')).toContain('pricing_plan_build_hour_per_month')
  expect(resolveTranslationContext('2 build hours/month')).toContain('pricing_plan_build_hours_per_month')
  expect(resolveTranslationContext('33+ build hours/month')).toContain('pricing_plan_build_hours_per_month')
  expect(resolveTranslationContext('30 build minutes/month')).toContain('pricing_plan_build_minutes_per_month')
  expect(resolveTranslationContext('2 build hours')).toContain('native_build_builder_build_hours')
  expect(resolveTranslationContext('33 build hours+')).toContain('native_build_builder_build_hours')
})
