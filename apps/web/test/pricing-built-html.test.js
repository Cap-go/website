import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FORBIDDEN_REFUND_GUARANTEE_EN } from './forbidden-refund-guarantee-patterns.js'

const distPages = [
  join(import.meta.dir, '..', 'dist', 'pricing', 'index.html'),
  join(import.meta.dir, '..', 'dist', 'native-build', 'index.html'),
]

test('built English pricing and native-build HTML never advertise a money-back guarantee', () => {
  for (const distPath of distPages) {
    if (!existsSync(distPath)) {
      throw new Error(`Missing ${distPath}. Run "bun run build:web" before this test.`)
    }
    const html = readFileSync(distPath, 'utf8')
    expect(html, distPath).not.toMatch(FORBIDDEN_REFUND_GUARANTEE_EN)
  }
})