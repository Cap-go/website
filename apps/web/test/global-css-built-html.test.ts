import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

test('built pages version the stable global stylesheet URL with the emitted CSS content', () => {
  const dist = join(import.meta.dir, '..', 'dist')
  const css = readFileSync(join(dist, '_astro/global.css'))
  const version = createHash('sha256').update(css).digest('hex').slice(0, 16)

  for (const page of ['index.html', 'pricing/index.html']) {
    const html = readFileSync(join(dist, page), 'utf8')
    expect(html.match(/href="\/_astro\/global\.css[^"]*"/g)).toEqual([`href="/_astro/global.css?v=${version}"`])
  }
})
