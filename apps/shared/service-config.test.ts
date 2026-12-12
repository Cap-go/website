import { expect, test } from 'bun:test'
import { TRANSLATED_LOCALES } from './translationReadiness'
import distrib from '../distrib-worker/cloudflare.config'
import outrank from '../outrank-worker/cloudflare.config'
import translation from '../translation-worker/cloudflare.config'

for (const mode of ['production', 'development']) {
  const ctx = { mode, isPreview: false }
  const dev = mode === 'development'
  const suffix = dev ? '-development' : ''

  test(mode + ' webhook domains and dispatch events', () => {
    for (const [provider, config] of Object.entries({ distrib, outrank })) {
      const { worker } = config(ctx)
      expect(worker.name).toBe('capgo-' + provider + '-webhook' + suffix)
      expect(worker.domains).toEqual([provider + suffix + '.capgo.app'])
      expect(worker.env.GITHUB_EVENT_TYPE.value).toBe(provider + '_publish_articles')
    }
  })

  test(mode + ' translation routes, storage and queue limits', () => {
    const { worker } = translation(ctx)
    const host = dev ? 'development.capgo.app' : 'capgo.app'
    const routes = worker.triggers.filter(trigger => trigger.type === 'fetch')
    expect(routes.map(route => route.pattern)).toEqual(
      TRANSLATED_LOCALES.flatMap(locale => [host + '/' + locale, host + '/' + locale + '/*']),
    )
    expect(worker.env.WEB.worker).toBe('capgo-website' + suffix)
    expect(worker.env.DOCS.worker).toBe('capgo-docs' + suffix)
    expect(worker.env.TRANSLATION_STORE.name).toBe('capgo-translation-cache' + suffix)
    expect(worker.env.TRANSLATION_COORDINATOR.worker).toBe(worker.name)
    expect(worker.exports.TranslationCoordinator.storage).toBe('legacy-kv')
    const queues = worker.triggers.filter(trigger => trigger.type === 'queue')
    const queueNames = ['capgo-translation-priority-refresh' + suffix, 'capgo-translation-refresh' + suffix]
    expect(queues.map(queue => queue.name)).toEqual(queueNames)
    expect([worker.env.TRANSLATION_PRIORITY_QUEUE.name, worker.env.TRANSLATION_QUEUE.name]).toEqual(queueNames)
    expect(queues.map(queue => [queue.maxConcurrency, queue.maxRetries, queue.retryDelay])).toEqual([[dev ? 4 : 12, 3, 15], [dev ? 2 : 6, 3, 60]])
  })
}

test('service Workers reject unsupported modes and preview deployments', () => {
  for (const config of [distrib, outrank, translation]) {
    expect(() => config({ mode: 'staging', isPreview: false })).toThrow()
    expect(() => config({ mode: 'production', isPreview: true })).toThrow()
  }
})
