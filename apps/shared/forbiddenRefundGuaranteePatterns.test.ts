import { expect, test } from 'bun:test'
import { translatedTextAdvertisesRefundGuaranteeMarketing } from './forbiddenRefundGuaranteePatterns.ts'

test('Spanish denial of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No se garantiza la devolución del dinero.', 'es')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Sin garantía de devolución del dinero.', 'es')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No ofrecemos garantía de devolución.', 'es')).toBe(false)
})

test('Spanish guarantee marketing phrases still match', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Prueba con garantía de devolución de 14 días.', 'es')).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Reembolso garantizado si no estás satisfecho.', 'es')).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Devolución del dinero garantizada durante 14 días.', 'es')).toBe(
    true,
  )
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing('Sin tarjeta de crédito, con garantía de devolución.', 'es'),
  ).toBe(true)
})

test('French guarantee marketing is not hidden by unrelated sans negation', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Sans carte bancaire, satisfait ou remboursé.', 'fr')).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Aucune garantie de remboursement.', 'fr')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Pas de remboursement garanti.', 'fr')).toBe(false)
})

test('German direct negation of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Keine Geld-zurück-Garantie.', 'de')).toBe(false)
})

test('Japanese denials after the guarantee phrase are not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('返金保証はありません。', 'ja')).toBe(false)
})

test('Japanese guarantee marketing still matches', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('14日間の返金保証付きトライアル。', 'ja')).toBe(true)
})

test('English direct denial of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No money-back guarantee.', 'en')).toBe(false)
})

test('Unrelated Spanish denial in another sentence does not excuse guarantee marketing', () => {
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing(
      'No ofrecemos soporte telefónico. Garantía de devolución de 14 días.',
      'es',
    ),
  ).toBe(true)
})

test('Unrelated Spanish denial does not excuse a later guarantee claim', () => {
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing(
      'No ofrecemos devoluciones por cambio de opinión. Prueba con garantía de devolución de 14 días.',
      'es',
    ),
  ).toBe(true)
})