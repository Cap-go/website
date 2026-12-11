import { expect, test } from 'bun:test'
import { buildPricingFaqLdJsonQuestions, buildPricingFaqSections } from '../src/lib/pricingFaqContent.ts'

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
