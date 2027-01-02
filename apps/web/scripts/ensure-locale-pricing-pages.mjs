import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'src/pages/pricing.astro')
const locales = ['de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh']

const sourceText = readFileSync(source, 'utf8')

for (const locale of locales) {
  const targetDir = join(root, 'src/pages', locale)
  const target = join(targetDir, 'pricing.astro')
  mkdirSync(targetDir, { recursive: true })
  if (existsSync(target)) {
    const current = readFileSync(target, 'utf8')
    if (current === sourceText) continue
  }
  copyFileSync(source, target)
}