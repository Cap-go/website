import { bindings, defineConfig, triggers } from 'cf/config'

// Development must run the Worker for every asset to apply noindex headers.
const productionRules = [
  '/*',
  '!/_docs/*.js',
  '!/_docs/*.mjs',
  '!/_docs/*.css',
  '!/_docs/*.woff2',
  '!/_docs/*.woff',
  '!/_docs/*.ttf',
  '!/_docs/*.otf',
  '!/_docs/*.svg',
  '!/_docs/*.png',
  '!/_docs/*.jpg',
  '!/_docs/*.jpeg',
  '!/_docs/*.avif',
  '!/_docs/*.gif',
  '!/_docs/*.ico',
]

const paths = ['/llms.txt', '/llms-full.txt', '/llms-small.txt', '/_llms-txt*', '/docs*', '/_docs*', '/sitemap-docs*']

export default defineConfig(({ mode, isPreview }) => {
  if (mode && mode !== 'development' && mode !== 'production') throw new Error('Expected development or production mode')
  const development = mode === 'development'
  const production = !development && !isPreview
  return {
    worker: {
      name: development ? 'capgo-docs-development' : 'capgo-docs',
      entrypoint: './src/worker/index.ts',
      compatibilityDate: '2026-03-29',
      compatibilityFlags: ['nodejs_compat', 'disable_nodejs_process_v2'],
      workersDev: false,
      triggers: isPreview ? undefined : paths.map((path) =>
        triggers.fetch({
          pattern: (development ? 'development.capgo.app' : 'capgo.app') + path,
          zone: 'capgo.app',
        }),
      ),
      assets: {
        notFoundHandling: '404-page',
        runWorkerFirst: development ? true : productionRules,
      },
      env: {
        ASSETS: bindings.assets(),
        TRANSLATION_STORE: bindings.r2({ name: production ? 'capgo-translation-cache' : 'capgo-translation-cache-development' }),
      },
    },
  }
})
