import { expect, test } from 'bun:test'
import { translatedTextAdvertisesRefundGuaranteeMarketing } from './forbiddenRefundGuaranteePatterns.ts'

test('Spanish denial of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No se garantiza la devolución del dinero.', 'es')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Sin garantía de devolución del dinero.', 'es')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No ofrecemos garantía de devolución.', 'es')).toBe(false)
})

test('Spanish money-back offer phrasing without garantía still matches', () => {
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing('Ofrecemos devolución del dinero si no está satisfecho.', 'es'),
  ).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No ofrecemos devolución del dinero.', 'es')).toBe(false)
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
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Pas de garantie satisfait ou remboursé.', 'fr')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Sans garantie « satisfait ou remboursé ».', 'fr')).toBe(false)
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing(
      'Pas de garantie satisfait ou remboursé, mais essai satisfait ou remboursé.',
      'fr',
    ),
  ).toBe(true)
})

test('German direct negation of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Keine Geld-zurück-Garantie.', 'de')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Keine Geld zurück Garantie.', 'de')).toBe(false)
})

test('Japanese denials after the guarantee phrase are not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('返金保証はありません。', 'ja')).toBe(false)
})

test('Indonesian, Italian, and Chinese direct denials are not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Tidak ada garansi uang kembali.', 'id')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Non è prevista alcuna garanzia di rimborso.', 'it')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我们不提供退款保证。', 'zh')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我们不提供退款保證。', 'zh')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我們沒有退款保證。', 'zh')).toBe(false)
})

test('Indonesian jaminan denial uses the same rule as garansi', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Tidak ada jaminan uang kembali.', 'id')).toBe(false)
})

test('Repeated Chinese denials do not count as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('没有退款保证也没有退款保证', 'zh')).toBe(false)
})

test('An earlier prefix denial does not suppress a later affirmative guarantee', () => {
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing('Sin garantía de devolución pero reembolso garantizado.', 'es'),
  ).toBe(true)
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing('No money-back guarantee but a satisfaction guarantee.', 'en'),
  ).toBe(true)
})

test('Fullwidth punctuation separates denial from a later guarantee claim', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我们不提供退款保证！退款保证14天。', 'zh')).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我们不提供退款保证。', 'zh')).toBe(false)
})

test('Line-wrapped Chinese denial does not suppress a later guarantee on the next line', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我们不提供退款保证\n退款保证14天', 'zh')).toBe(true)
})

test('Line-wrapped Spanish denial is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No ofrecemos\ngarantía de devolución.', 'es')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No ofrecemos garantía de devolución.', 'es')).toBe(false)
})

test('Denial in a prior clause does not suppress a later guarantee claim', () => {
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing(
      'Tidak ada garansi uang kembali. Dapatkan garansi uang kembali 14 hari.',
      'id',
    ),
  ).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('我们不提供退款保证，还有14天退款保证。', 'zh')).toBe(true)
  expect(
    translatedTextAdvertisesRefundGuaranteeMarketing(
      'Non è prevista alcuna garanzia di rimborso. Offriamo garanzia di rimborso 14 giorni.',
      'it',
    ),
  ).toBe(true)
})

test('Japanese guarantee marketing still matches', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('14日間の返金保証付きトライアル。', 'ja')).toBe(true)
})

test('English direct denial of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No money-back guarantee.', 'en')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No refund guarantee.', 'en')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No satisfaction guarantee.', 'en')).toBe(false)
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