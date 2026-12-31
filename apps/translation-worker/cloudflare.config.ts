import { bindings, defineConfig, exports, triggers } from 'cf/config'

// Keep deployed routes explicit. The config test checks them against the runtime locales.
const locales = ['de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'zh']

export default defineConfig(({ mode, isPreview }) => {
  if (isPreview || (mode && mode !== 'development' && mode !== 'production')) throw new Error('Expected development or production deployment')
  const development = mode === 'development'
  const suffix = development ? '-development' : ''
  const name = 'capgo-translation' + suffix
  const host = development ? 'development.capgo.app' : 'capgo.app'
  const priority = 'capgo-translation-priority-refresh' + suffix
  const refresh = 'capgo-translation-refresh' + suffix
  const queue = { maxBatchSize: 1, maxBatchTimeout: 1, maxRetries: 3 }

  return {
    accountId: '9ee3d7479a3c359681e3fab2c8cb22c0',
    worker: {
      name,
      compatibilityDate: '2026-05-01',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint: './src/index.ts',
      workersDev: false,
      limits: { cpuMs: 300000 },
      observability: { enabled: true, headSamplingRate: 0.1 },
      triggers: [
        ...locales.flatMap(locale => [
          triggers.fetch({ pattern: host + '/' + locale, zone: 'capgo.app' }),
          triggers.fetch({ pattern: host + '/' + locale + '/*', zone: 'capgo.app' }),
        ]),
        triggers.queue({ ...queue, name: priority, maxConcurrency: development ? 4 : 12, retryDelay: 15 }),
        triggers.queue({ ...queue, name: refresh, maxConcurrency: development ? 2 : 6, retryDelay: 60 }),
      ],
      env: {
        // Translation memory already caches by content hash. Leave the costly review pass off.
        TRANSLATION_MODEL: bindings.text('@cf/deepseek-ai/deepseek-v4.1-flash-1017'),
        TRANSLATION_DAILY_AI_CALL_LIMIT: bindings.text(development ? '334' : '1000'),
        TRANSLATION_DAILY_AI_TOKEN_LIMIT: bindings.text(development ? '1500000' : '4000000'),
        TRANSLATION_STORE: bindings.r2({ name: 'capgo-translation-cache' + suffix }),
        TRANSLATION_QUEUE: bindings.queue({ name: refresh }),
        TRANSLATION_PRIORITY_QUEUE: bindings.queue({ name: priority }),
        WEB: bindings.worker({ worker: 'capgo-website' + suffix }),
        DOCS: bindings.worker({ worker: 'capgo-docs' + suffix }),
        TRANSLATION_COORDINATOR: bindings.durableObject({ worker: name, exportName: 'TranslationCoordinator' }),
        PRICING_EXP_DISABLED: process.env.PRICING_EXP_DISABLED ? bindings.text(process.env.PRICING_EXP_DISABLED) : undefined,
        AI: bindings.ai({}),
      },
      // Preserve the existing v1_translation_coordinator namespace and storage backend.
      exports: { TranslationCoordinator: exports.durableObject({ storage: 'legacy-kv' }) },
    },
  }
})
