import { cloudflare } from '@cloudflare/vite-plugin'
import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'

// Astro owns dist. Bundle only the custom Worker and serve Astro's finished files verbatim.
if (!existsSync('dist/404.html')) throw new Error('Build the Astro site before packaging the Worker.')

export default defineConfig({
  publicDir: 'dist',
  build: { outDir: '.cloudflare/vite' },
  plugins: [
    cloudflare({
      // Share the translation Worker's local R2 manifests across all three dev servers.
      persistState: { path: '../translation-worker/.wrangler/state' },
      types: { generate: false },
      inspectorPort: false,
    }),
  ],
})
