import { expect, test } from 'bun:test'
import { resolveNotFoundRecoveryRedirect } from '../../shared/notFoundRecovery.ts'

const CASES = [
  ['/fr/blog/category/native-vs-web-apps/', '/fr/blog/'],
  ['/ko/articles/category/marketing/', '/ko/articles/'],
  ['/blog/kysely-capacitor-sqlite/fast-sql-dialect', '/blog/kysely-capacitor-sqlite/'],
  ['/it/blog/drizzle-orm-capacitor-sqlite/db/', '/it/blog/drizzle-orm-capacitor-sqlite/'],
  ['/plugins/capacitor-firebase-analytics/', '/docs/plugins/firebase-analytics/'],
  ['/id/plugins/capacitor-firebase-messaging', '/id/docs/plugins/firebase-messaging/'],
  ['/fr/live-updates/', '/fr/live-update/'],
  ['/cli/reference', '/docs/cli/commands/'],
  ['/cli/reference/', '/docs/cli/commands/'],
  ['/fr/cli/reference/build/', '/fr/docs/cli/reference/build/'],
  ['/blog/ai/foo.ts', '/articles/'],
]

const NULL_CASES = [
  '/solutions',
  '/blog/category/foo/extra/',
  '/blog/corporate-governance-code/foo.ts',
  '/capgo/message',
  '/pricing/-1/',
  '/fr/cli/overview/',
  '/blog/dist',
]

for (const [from, to] of CASES) {
  test(`resolveNotFoundRecoveryRedirect ${from} → ${to}`, () => {
    expect(resolveNotFoundRecoveryRedirect(from)).toBe(to)
  })
}

for (const from of NULL_CASES) {
  test(`resolveNotFoundRecoveryRedirect ${from} → null`, () => {
    expect(resolveNotFoundRecoveryRedirect(from)).toBeNull()
  })
}
