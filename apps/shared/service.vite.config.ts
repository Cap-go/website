import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: false,
  server: { port: 8787 },
  build: { outDir: '.cloudflare/vite' },
  plugins: [
    cloudflare({
      persistState: { path: '.wrangler/state' },
      types: { generate: false },
      inspectorPort: false,
      remoteBindings: false,
    }),
  ],
})
