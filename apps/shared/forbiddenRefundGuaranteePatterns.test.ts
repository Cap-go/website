import { expect, test } from 'bun:test'
import { translatedTextAdvertisesRefundGuaranteeMarketing } from './forbiddenRefundGuaranteePatterns.ts'

test('Spanish denial of money-back guarantee is not treated as marketing', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('No se garantiza la devolución del dinero.', 'es')).toBe(false)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Sin garantía de devolución del dinero.', 'es')).toBe(false)
})

test('Spanish guarantee marketing phrases still match', () => {
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Prueba con garantía de devolución de 14 días.', 'es')).toBe(true)
  expect(translatedTextAdvertisesRefundGuaranteeMarketing('Reembolso garantizado si no estás satisfecho.', 'es')).toBe(true)
})