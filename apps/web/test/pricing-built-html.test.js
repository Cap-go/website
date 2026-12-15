import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const FORBIDDEN_REFUND_GUARANTEE =
  /money-back guarantee|14-day guarantee|14-day satisfaction guarantee|satisfaction guarantee|refund guarantee|geld-zurück-garantie/i

const distPath = join(import.meta.dir, '..', 'dist', 'pricing', 'index.html')

test('built English pricing HTML never advertises a money-back guarantee', () => {
  if (!existsSync(distPath)) {
    throw new Error(`Missing ${distPath}. Run "bun run build:web" before this test.`)
  }
  const html = readFileSync(distPath, 'utf8')
  expect(html).not.toMatch(FORBIDDEN_REFUND_GUARANTEE)
})