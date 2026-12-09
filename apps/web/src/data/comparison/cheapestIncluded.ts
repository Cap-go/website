import type { IncludedInPriceBlock } from '@/data/comparison/includedInPriceTypes'
import { capawesomeIncludedInPrice } from '@/data/comparison/capawesomeIncludedInPrice'
import { hotcodepushIncludedInPrice } from '@/data/comparison/hotcodepushIncludedInPrice'
import { otakitIncludedInPrice } from '@/data/comparison/otakitIncludedInPrice'

export const cheapestIncludedBlocks: IncludedInPriceBlock[] = [
  capawesomeIncludedInPrice,
  hotcodepushIncludedInPrice,
  otakitIncludedInPrice,
]