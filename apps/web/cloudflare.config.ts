import { bindings, defineConfig } from 'cf/config'

// Development must run the Worker for every asset to apply noindex headers.
const productionRules = [
  '/*',
  '!/_astro/*.js',
  '!/_astro/*.mjs',
  '!/_astro/*.svg',
  '!/_astro/*.webp',
  '!/_astro/*.png',
  '!/_astro/*.jpg',
  '!/_astro/*.jpeg',
  '!/_astro/*.avif',
  '!/_astro/*.gif',
  '!/_astro/*.ico',
  '!/_astro/*.woff2',
  '!/_astro/*.woff',
  '!/_astro/*.ttf',
  '!/_astro/*.otf',
  '!/icons/*',
  '!/fonts/*',
  '!/avatars/*',
  '!/blog-images/*',
  '!/logo_cloud/*',
  '!/testimonial-avatars/*',
  '!/testimonial-logos/*',
  '!/store-app-icons/*',
  '!/how-it-works/*',
  '!/landing-demos/*',
  '!/app-store-assets/*',
  '!/native-build-assets/*',
  '!/native-purchases/*',
  '!/oss-apps/*',
  '!/social/*',
  '!/social-login-assets/*',
  '!/ads/*',
  '!/calendar/*',
  '!/date-picker/*',
  '!/agents/*.svg',
  '!/app-store-refusal-horror-story/*.svg',
  '!/brand/*.svg',
  '!/favicon.svg',
  '!/favicon.ico',
  '!/apple-touch-icon.png',
  '!/site.webmanifest',
  '!/capgo_logo.webp',
]

export default defineConfig(({ mode, isPreview }) => {
  if (mode && mode !== 'development' && mode !== 'production') throw new Error('Expected development or production mode')
  const development = mode === 'development'
  const production = !development && !isPreview
  const builder = production ? 'https://builder.capgo.app' : 'https://builder-preprod.capgo.app'
  const experiment = production && process.env.AB_VARIANT
  const sitemapScopeEnv =
    process.env.SITEMAP_SCOPE_ENV?.trim() ||
    (development ? 'dev' : production ? 'prod' : '')
  return {
    worker: {
      name: development ? 'capgo-website-development' : 'capgo-website',
      entrypoint: './src/worker/index.ts',
      compatibilityDate: '2026-03-29',
      compatibilityFlags: ['nodejs_compat', 'disable_nodejs_process_v2'],
      workersDev: false,
      previewUrls: true,
      domains: development ? ['development.capgo.app'] : ['capgo.app', 'mta-sts.capgo.app', 'mta-sts.usecapgo.com'],
      assets: {
        htmlHandling: 'force-trailing-slash',
        notFoundHandling: '404-page',
        runWorkerFirst: development ? true : productionRules,
      },
      env: {
        ASSETS: bindings.assets(),
        TRANSLATION_STORE: bindings.r2({ name: production ? 'capgo-translation-cache' : 'capgo-translation-cache-development' }),
        CAPGO_API: production ? bindings.worker({ worker: 'capgo_api-prod' }) : undefined,
        PUBLIC_MCP_RATE_LIMITER: bindings.rateLimit({ namespace: production ? '1001' : '1002', simple: { limit: 60, period: 60 } }),
        LIVE_UPDATE_METRICS_URL: bindings.text('https://api.capgo.app/private/website_stats/live_updates'),
        BUILDER_METRICS_URL: bindings.text(builder + '/stats/public'),
        BUILDER_VARIANTS_URL: bindings.text(builder + '/variants/public'),
        AB_FLAG: experiment ? bindings.text(process.env.AB_FLAG ?? '') : undefined,
        AB_VARIANT: experiment ? bindings.text(experiment) : undefined,
        PRICING_EXP_DISABLED: process.env.PRICING_EXP_DISABLED ? bindings.text(process.env.PRICING_EXP_DISABLED) : undefined,
        WORKER_VERSION_METADATA: bindings.versionMetadata(),
        SITEMAP_SCOPE_ENV: bindings.text(sitemapScopeEnv),
      },
    },
  }
})
