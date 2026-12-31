import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const published = 'apps/web/src/content/blog/en'
const article = '---\ntitle: Example\ntag: security\n---\nBody\n'

for (const [override, target] of [['', 'staged'], ['custom', 'custom']]) {
  test('normalizes only the selected blog directory: ' + target, () => {
    const cwd = mkdtempSync(join(tmpdir(), 'blog-tags-'))
    try {
      const directories = [published, 'staged', 'custom']
      for (const dir of directories) {
        mkdirSync(join(cwd, dir), { recursive: true })
        writeFileSync(join(cwd, dir, 'post.md'), article)
      }
      const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'normalize_tags.ts')], {
        cwd,
        env: { ...process.env, BLOG_DIR: override, OUTRANK_BLOG_DIR: 'staged' },
      })
      expect(result.exitCode).toBe(0)
      for (const dir of directories) {
        const content = readFileSync(join(cwd, dir, 'post.md'), 'utf8')
        if (dir === target) expect(content).toContain('tag: Security')
        else expect(content).toBe(article)
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  })
}
