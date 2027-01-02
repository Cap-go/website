import { expect, test } from 'bun:test'
import { translatedTextAdvertisesRefundGuaranteeMarketing as advertisesMarketing } from './forbiddenRefundGuaranteePatterns.ts'

type LocaleCase = readonly [text: string, locale: string, advertises: boolean]

function expectMarketingCases(cases: readonly LocaleCase[], label: string) {
  test(label, () => {
    for (const [text, locale, advertises] of cases) {
      expect(advertisesMarketing(text, locale)).toBe(advertises)
    }
  })
}

const denialCases: readonly LocaleCase[] = [
  ['No se garantiza la devolución del dinero.', 'es', false],
  ['Sin garantía de devolución del dinero.', 'es', false],
  ['No ofrecemos garantía de devolución.', 'es', false],
  ['No ofrecemos\ngarantía de devolución.', 'es', false],
  ['No ofrecemos devolución del dinero.', 'es', false],
  ['Aucune garantie de remboursement.', 'fr', false],
  ['Pas de remboursement garanti.', 'fr', false],
  ['Pas de garantie satisfait ou remboursé.', 'fr', false],
  ['Sans garantie « satisfait ou remboursé ».', 'fr', false],
  ['Keine Geld-zurück-Garantie.', 'de', false],
  ['Keine Geld zurück Garantie.', 'de', false],
  ['返金保証はありません。', 'ja', false],
  ['Tidak ada garansi uang kembali.', 'id', false],
  ['Tidak ada jaminan uang kembali.', 'id', false],
  ['Non è prevista alcuna garanzia di rimborso.', 'it', false],
  ['Nessuna garanzia di rimborso.', 'it', false],
  ['Sin reembolso garantizado.', 'es', false],
  ['我们不提供无理由退款。', 'zh', false],
  ['我们不提供退款保证。', 'zh', false],
  ['我们不提供退款保證。', 'zh', false],
  ['我們沒有退款保證。', 'zh', false],
  ['我们不提供退款保证。', 'zh', false],
  ['没有退款保证也没有退款保证', 'zh', false],
  ['No money-back guarantee.', 'en', false],
  ['No refund guarantee.', 'en', false],
  ['No satisfaction guarantee.', 'en', false],
  ['No 14-day guarantee.', 'en', false],
  ['我们没有满意保证。', 'zh', false],
  ['我们不提供满意保证。', 'zh', false],
  ['我们不提供供应商的退款保证。', 'zh', false],
  ['我们不提供有条件的退款保证。', 'zh', false],
  ['我们不提供有条件的满意保证。', 'zh', false],
  ['我們不提供有條件的滿意保證。', 'zh', false],
  ['환불 보장은 없습니다.', 'ko', false],
  ['환불 보장은 없음.', 'ko', false],
  ['환불 보장은 없어요.', 'ko', false],
]

const marketingCases: readonly LocaleCase[] = [
  ['Ofrecemos devolución del dinero si no está satisfecho.', 'es', true],
  ['Prueba con garantía de devolución de 14 días.', 'es', true],
  ['Reembolso garantizado si no estás satisfecho.', 'es', true],
  ['Devolución del dinero garantizada durante 14 días.', 'es', true],
  ['Sin tarjeta de crédito, con garantía de devolución.', 'es', true],
  ['Sans carte bancaire, satisfait ou remboursé.', 'fr', true],
  ['Pas de garantie satisfait ou remboursé, mais essai satisfait ou remboursé.', 'fr', true],
  ['14日間の返金保証付きトライアル。', 'ja', true],
  ['Sin garantía de devolución pero reembolso garantizado.', 'es', true],
  ['No money-back guarantee but a satisfaction guarantee.', 'en', true],
  ['我们不提供退款保证！退款保证14天。', 'zh', true],
  ['我们不提供退款保证\n退款保证14天', 'zh', true],
  [
    'Tidak ada garansi uang kembali. Dapatkan garansi uang kembali 14 hari.',
    'id',
    true,
  ],
  ['我们不提供退款保证，还有14天退款保证。', 'zh', true],
  ['我们不提供支持但提供满意保证。', 'zh', true],
  ['我们不提供咨询但提供退款保证。', 'zh', true],
  ['我们不提供支持却有退款保证。', 'zh', true],
  ['我们不提供支持却有满意保证。', 'zh', true],
  ['我们不提供支持却有滿意保證。', 'zh', true],
  ['我们不提供支持且有退款保证。', 'zh', true],
  ['我们不提供支持且\n有退款保证。', 'zh', true],
  ['Garansi\u00a0uang kembali selama 14 hari.', 'id', true],
  ['Garansi\nuang kembali selama 14 hari.', 'id', true],
  ['Sin reembolso garantizado. Reembolso garantizado en 14 días.', 'es', true],
  ['Nessuna garanzia di rimborso. Garanzia di rimborso di 14 giorni.', 'it', true],
  ['환불 보장은 없음. 만족 보장이 있습니다.', 'ko', true],
  [
    'Non è prevista alcuna garanzia di rimborso. Offriamo garanzia di rimborso 14 giorni.',
    'it',
    true,
  ],
  [
    'No ofrecemos soporte telefónico. Garantía de devolución de 14 días.',
    'es',
    true,
  ],
  [
    'No ofrecemos devoluciones por cambio de opinión. Prueba con garantía de devolución de 14 días.',
    'es',
    true,
  ],
]

expectMarketingCases(denialCases, 'Direct denials and negated guarantee phrases are not marketing')
expectMarketingCases(marketingCases, 'Affirmative guarantee and money-back marketing still matches')