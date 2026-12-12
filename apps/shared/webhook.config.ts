import { bindings, defineConfig } from 'cf/config'

export function webhookConfig(provider: 'distrib' | 'outrank') {
  return defineConfig(({ mode, isPreview }) => {
    if (isPreview || (mode && mode !== 'development' && mode !== 'production')) throw new Error('Expected development or production deployment')
    const suffix = mode === 'development' ? '-development' : ''
    return {
      accountId: '9ee3d7479a3c359681e3fab2c8cb22c0',
      worker: {
        name: 'capgo-' + provider + '-webhook' + suffix,
        compatibilityDate: '2026-05-12',
        compatibilityFlags: ['nodejs_compat'],
        entrypoint: './src/index.ts',
        workersDev: false,
        domains: [provider + suffix + '.capgo.app'],
        observability: { enabled: true, headSamplingRate: 1 },
        env: {
          GITHUB_OWNER: bindings.text('Cap-go'),
          GITHUB_REPO: bindings.text('website'),
          GITHUB_EVENT_TYPE: bindings.text(provider + '_publish_articles'),
        },
      },
    }
  })
}
