import cloudflare from '@astrojs/cloudflare'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'
import icon from 'astro-icon'
import { sessionDrivers } from 'astro/config'
import { isGonePath } from './gonePaths.ts'
import { resolveLegacyPathRedirect } from './legacyPathRedirects.ts'
import { pluginMarketingRedirectsToDocs } from './pluginMarketingRedirects.ts'

const sharedServerOptions = {
  port: 3000,
  open: false,
  host: '0.0.0.0',
}

function withSitemapLastMod(item, pageLastModDates) {
  const urlPath = new URL(item.url).pathname
  const lastmod = pageLastModDates.get(urlPath)
  if (lastmod) {
    item.lastmod = lastmod.toISOString()
  }
  return item
}

export function buildSharedAstroBaseConfig({ siteDomain, defaultLocale, locales = [defaultLocale], cpuCount, build = {}, compressHTML = false }) {
  const { output = 'server', ...buildOptions } = build
  const baseConfig = {
    trailingSlash: 'always',
    site: `https://${siteDomain}`,
    output,
    compressHTML,
    i18n: {
      locales,
      defaultLocale,
      routing: {
        redirectToDefaultLocale: false,
      },
    },
    build: {
      concurrency: cpuCount,
      inlineStylesheets: 'auto',
      ...buildOptions,
    },
    server: { ...sharedServerOptions },
    preview: { ...sharedServerOptions },
  }

  if (output === 'server') {
    baseConfig.adapter = cloudflare()
    baseConfig.session = {
      driver: sessionDrivers.null(),
    }
  }

  return baseConfig
}

export function buildSharedIntegrations({ pluginIcons, pageLastModDates, sitemapFilenameBase = 'sitemap', customSitemaps = [] }) {
  return [
    icon({
      include: {
        heroicons: pluginIcons,
      },
    }),
    sitemap({
      filenameBase: sitemapFilenameBase,
      customSitemaps,
      changefreq: 'weekly',
      priority: 0.7,
      // No build-time default: a page without a known content date is listed without lastmod.
      filter: (page) => {
        const pathname = new URL(page).pathname
        const normalized = pathname.endsWith('/') ? pathname : `${pathname}/`
        if (
          normalized.endsWith('/404/') ||
          normalized.endsWith('/410/') ||
          normalized === '/featured/' ||
          normalized === '/tools/ios-udid-finder/result/' ||
          normalized.startsWith('/why/') ||
          normalized.includes('/plugins/tailwind-capacitor/demo/shell/')
        ) {
          return false
        }
        const pluginMatch = /^\/plugins\/([^/]+)\/$/.exec(normalized)
        if (pluginMatch && pluginMarketingRedirectsToDocs(pluginMatch[1])) return false
        if (isGonePath(normalized) || resolveLegacyPathRedirect(normalized)) return false
        return true
      },
      serialize(item) {
        return withSitemapLastMod(item, pageLastModDates)
      },
    }),
  ]
}

function assetBasename(value) {
  const normalized = (value || 'asset').replaceAll('\\', '/')
  const fileName = normalized.split('/').pop() || 'asset'
  const extIndex = fileName.lastIndexOf('.')
  return extIndex > 0 ? fileName.slice(0, extIndex) : fileName
}

function sanitizeAssetBasename(value) {
  return (
    assetBasename(value)
      .replace(/@_@astro/gi, '-astro')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'asset'
  )
}

function buildAssetFileNames(assetsDir) {
  return (assetInfo) => {
    const rawName = assetInfo.name || assetInfo.names?.[0] || 'asset'
    const safeName = sanitizeAssetBasename(rawName)
    const isCss = rawName.toLowerCase().endsWith('.css')

    if (isCss && safeName === 'global') return `${assetsDir}/global[extname]`
    if (isCss) return `${assetsDir}/${safeName}.[hash][extname]`

    return `${assetsDir}/${safeName}.[hash][extname]`
  }
}

export function buildSharedViteConfig({ srcDir, publicDir, cpuCount, optimizeDepsInclude = [], extraPlugins = [], ssrNoExternal, assetsDir = '_astro' }) {
  const viteConfig = {
    resolve: {
      alias: [
        { find: '@', replacement: srcDir.slice(0, -1) },
        { find: '~public', replacement: publicDir },
        { find: /^\/src\//, replacement: srcDir },
      ],
    },
    build: {
      target: 'es2022',
      reportCompressedSize: false,
      chunkSizeWarningLimit: 1000,
      minify: 'esbuild',
      cssMinify: 'esbuild',
      rollupOptions: {
        output: {
          assetFileNames: buildAssetFileNames(assetsDir),
          manualChunks: undefined,
        },
        maxParallelFileOps: cpuCount * 3,
      },
    },
    plugins: [tailwindcss(), ...extraPlugins],
  }

  if (ssrNoExternal) {
    viteConfig.ssr = {
      noExternal: ssrNoExternal,
    }
  }

  if (optimizeDepsInclude.length > 0) {
    viteConfig.optimizeDeps = {
      include: optimizeDepsInclude,
    }
  }

  return viteConfig
}
