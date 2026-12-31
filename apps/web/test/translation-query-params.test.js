import { expect, test } from 'bun:test'
import { languageLinkSearch, normalizedTranslationSearchParams, shouldIgnoreTranslationQueryParam } from '../../shared/translationQueryParams.ts'

test('ignores attribution and signup tracking query keys', () => {
  expect(shouldIgnoreTranslationQueryParam('first_touch_type')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('first_touch_path')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('signup_source')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('offer')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('pricing_exp')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('ref')).toBe(true)
})

test('ignores utm params', () => {
  expect(shouldIgnoreTranslationQueryParam('utm_source')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('utm_campaign')).toBe(true)
})

test('ignores common cache-buster query keys', () => {
  expect(shouldIgnoreTranslationQueryParam('cb')).toBe(true)
  expect(shouldIgnoreTranslationQueryParam('nocache')).toBe(true)
})

test('keeps unknown params for cache keying', () => {
  expect(shouldIgnoreTranslationQueryParam('locale')).toBe(false)
})

test('ignores modular builder params (scale, addons, interval) on register paths so localized register pages reuse translation cache', () => {
  const plain = normalizedTranslationSearchParams(new URL('https://capgo.app/fr/register/')).toString()
  expect(plain).toBe('')

  for (const url of [
    'https://capgo.app/fr/register/?pricing_exp=modular_pricing&scale=growth&addons=sso_rbac_audit&interval=yearly',
    'https://capgo.app/fr/register?pricing_exp=modular_pricing&scale=starter&addons=custom_domain,managed_byoc&interval=monthly',
    'https://capgo.app/register/?pricing_exp=modular_pricing&scale=hyper&interval=yearly',
    'https://capgo.app/ja/register/?scale=scale&addons=compliance_legal&interval=monthly',
  ]) {
    expect(normalizedTranslationSearchParams(new URL(url)).toString()).toBe(plain)
  }
})

test('keeps generic scale, addons, and interval params on non-register paths', () => {
  expect(shouldIgnoreTranslationQueryParam('scale', '/fr/docs/')).toBe(false)
  expect(shouldIgnoreTranslationQueryParam('addons', '/fr/docs/')).toBe(false)
  expect(shouldIgnoreTranslationQueryParam('interval', '/fr/docs/')).toBe(false)
  expect(shouldIgnoreTranslationQueryParam('scale')).toBe(false)

  const docsParams = normalizedTranslationSearchParams(
    new URL('https://capgo.app/fr/docs/?scale=2&interval=month&addons=foo&pricing_exp=modular_pricing'),
  ).toString()
  expect(docsParams).toBe('addons=foo&interval=month&scale=2')
})

test('language links drop only the pricing selection and keep every other query param', () => {
  const search = (path) => languageLinkSearch(new URL(path, 'https://capgo.app'))
  expect(search('/fr/register/?utm_source=x&PRICING_EXP=control&scale=growth&addons=a&addons=b&interval=yearly&plan=team')).toBe('?utm_source=x&plan=team')
  expect(search('/fr/register/?scale=growth')).toBe('')
  // Unrelated pages keep their query exactly as sent, encoding included.
  expect(search('/fr/docs/?q=a%20b&scale=2&interval=month&addons=foo')).toBe('?q=a%20b&scale=2&interval=month&addons=foo')
})
