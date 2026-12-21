import { z } from 'zod'
import { actions, pluginCategories, pluginCount } from '../config/plugins'
import { toolCatalog, type ToolSlug } from '../lib/tools/catalog'

const searchInput = z
  .object({
    query: z.string().trim().min(1).max(200),
    limit: z.number().int().min(1).max(20).default(8),
  })
  .strict()
const pluginsInput = z
  .object({
    query: z.string().trim().max(200).default(''),
    category: z.enum(pluginCategories.map((category) => category.id)).optional(),
    offset: z.number().int().min(0).max(10000).default(0),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict()
const noArguments = z.object({}).strict()

export const publicTools = [
  {
    name: 'capgo_search_docs',
    // Queries the external docs search index.
    openWorldHint: true,
    title: 'Search Capgo docs',
    description: 'Search English Capgo documentation. Returns page titles, URLs, and snippets. No account needed.',
    inputSchema: searchInput,
  },
  {
    name: 'capgo_list_plugins',
    // Reads only data bundled with the site.
    openWorldHint: false,
    title: 'Find Capgo plugins',
    description: 'Search the current Capgo plugin registry by name, description, or category. Paginate with offset and limit. No account needed.',
    inputSchema: pluginsInput,
  },
  {
    name: 'capgo_list_free_tools',
    // Reads only data bundled with the site.
    openWorldHint: false,
    title: 'Find free signing tools',
    description: 'List free Capgo browser tools with usage guidance. Discovery only: does not generate keys, certificates, or device profiles.',
    inputSchema: noArguments,
  },
  {
    name: 'capgo_start_signup',
    openWorldHint: false,
    title: 'Start Capgo signup',
    description: 'Get the signup link to show the user when they want a Capgo account. The user completes registration in their browser. Never collect credentials.',
    inputSchema: noArguments,
  },
]

const commands = z.discriminatedUnion('name', [
  z.object({ name: z.literal('capgo_search_docs'), arguments: searchInput }),
  z.object({ name: z.literal('capgo_list_plugins'), arguments: pluginsInput }),
  z.object({ name: z.literal('capgo_list_free_tools'), arguments: noArguments }),
  z.object({ name: z.literal('capgo_start_signup'), arguments: noArguments }),
])

const docsResponse = z.object({
  hits: z.array(
    z.object({
      url: z.string(),
      content: z.string().nullish(),
      hierarchy: z.record(z.string(), z.string().nullable()).optional(),
    }),
  ),
})

const guidance: Record<ToolSlug, string> = {
  'ios-certificate-generator':
    'Open the browser tool to create a CSR, then follow the Apple Developer certificate and P12 steps. Keep signing material local; never send private keys or passwords to an agent.',
  'android-keystore-generator': 'Open the browser tool to generate a release keystore and fingerprints. Keep the keystore and password on your device.',
  'ios-udid-finder': 'Open the tool in Safari on the target iPhone or iPad. Review the configuration profile before installing it to collect the device identifier.',
  'ios-provisioning-profile-inspector':
    'Open the browser tool and drop your .mobileprovision file locally to inspect entitlements, UDIDs, and expiry, or verify that it matches a .cer or .p12 certificate.',
  'p12-certificate-converter':
    'Open the browser tool to convert Apple .cer and .key files into a .p12, inspect expiry and fingerprints, repack legacy OpenSSL 3 archives, or copy Base64 for CI.',
  'android-sha256-fingerprint-extractor':
    'Open the browser tool and select an Android .p12 keystore, PEM certificate, or signed APK/AAB locally to extract SHA-1, SHA-256, and Facebook Base64 key hashes.',
  'deep-link-validator':
    'Open the browser tool to generate or live-validate iOS apple-app-site-association (AASA) and Android assetlinks.json files along with native manifest snippets.',
  'ios-privacy-manifest-generator':
    'Open the browser tool to select Required Reason APIs and SDK presets, then export and validate an App Store-ready PrivacyInfo.xcprivacy manifest.',
  'app-icon-splash-generator':
    'Open the browser tool to upload a 1024x1024 icon locally, preview iOS 18 light/dark/tinted and Android adaptive masks, and download a ready-to-use asset ZIP.',
  'ipa-apk-analyzer':
    'Open the browser tool and drop an .ipa, .apk, or .aab file locally to inspect bundle metadata, permissions, Capacitor plugins, largest assets, and Android 16KB ELF alignment.',
  'mobile-safe-area-simulator':
    'Open the browser tool to preview iPhone Dynamic Island and Android 15/16 edge-to-edge bars and copy tested CSS, Tailwind, or Capacitor safe-area snippets.',
  'app-store-screenshot-generator': 'Open the browser tool to frame mobile screenshots for App Store and Google Play sizes with zero watermark and check ASO character limits.',
  'mobile-permissions-generator':
    'Open the browser tool to pick native mobile capabilities and generate App Review-ready iOS Info.plist descriptions and Android 14-16 AndroidManifest.xml permissions.',
}

function plainText(value: string): string {
  const entities: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }
  return value.replaceAll(/&(?:amp|lt|gt|quot|#39);/g, (entity) => entities[entity] ?? entity)
}

async function readCachedDocs(cache: Cache | undefined, key: Request): Promise<{ results: unknown[] } | null> {
  if (!cache) return null
  try {
    const cached = await cache.match(key)
    if (!cached) return null
    const parsed = await cached.json()
    return parsed && typeof parsed === 'object' && Array.isArray((parsed as { results?: unknown }).results) ? (parsed as { results: unknown[] }) : null
  } catch {
    return null
  }
}

async function writeCachedDocs(cache: Cache | undefined, key: Request, payload: unknown): Promise<void> {
  if (!cache) return
  try {
    await cache.put(key, new Response(JSON.stringify(payload), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } }))
  } catch {
    // Cache write errors must not discard a successful search response.
  }
}

async function searchDocs(query: string, limit: number, requestUrl: string, fetchImpl: typeof fetch, cache?: Cache) {
  const normalizedQuery = query.trim().replaceAll(/\s+/g, ' ')
  const key = new Request(new URL(`/mcp/public/cache/docs?${new URLSearchParams({ query: normalizedQuery.toLowerCase(), limit: String(limit) })}`, requestUrl))
  const cached = await readCachedDocs(cache, key)
  if (cached) return cached

  // This is the same public search-only key used by the documentation search box.
  const response = await fetchImpl('https://R0TIQUJRSN-dsn.algolia.net/1/indexes/capgo/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Algolia-Application-Id': 'R0TIQUJRSN', 'X-Algolia-API-Key': '039b8d50eaa068b9ff8726d912c6f388' },
    body: JSON.stringify({
      query: normalizedQuery,
      hitsPerPage: limit * 3,
      facetFilters: ['lang:en'],
      attributesToRetrieve: ['url', 'hierarchy', 'content'],
      attributesToHighlight: [],
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('Documentation search unavailable')
  const data = docsResponse.parse(await response.json())
  const seen = new Set<string>()
  const results = []
  for (const hit of data.hits) {
    const url = URL.parse(hit.url)
    if (url?.origin !== 'https://capgo.app' || !url.pathname.startsWith('/docs/') || seen.has(url.href)) continue
    seen.add(url.href)
    const title = Object.entries(hit.hierarchy ?? {})
      .filter(([level, text]) => level !== 'lvl0' && text)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, text]) => text)
      .join(' > ')
    results.push({
      title: plainText(title || hit.url),
      url: url.href,
      snippet: plainText(hit.content ?? '')
        .replaceAll(/\s+/g, ' ')
        .slice(0, 300),
    })
    if (results.length >= limit) break
  }
  const payload = { results }
  await writeCachedDocs(cache, key, payload)
  return payload
}

function textResult(value: unknown, isError = false) {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], ...(isError ? { isError: true } : {}) }
}

type AssetFetcher = { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> }

const pluginDirectoryEntry = z.object({ urls: z.object({ github: z.string(), capgo: z.string().optional(), docs: z.string().optional() }) })
const pluginDirectory = z.object({ plugins: z.array(pluginDirectoryEntry) })

/**
 * capgo.app/plugins/<slug>/ only exists for plugins with a tutorial or demo, which the build records in the
 * prerendered /plugins.json. Read it from the static assets so the tool never links to a missing page.
 */
async function loadPluginPages(requestUrl: string, assets?: AssetFetcher): Promise<Map<string, { capgo?: string; docs?: string }>> {
  if (!assets) return new Map()
  try {
    const response = await assets.fetch(new Request(new URL('/plugins.json', requestUrl)))
    if (!response.ok) return new Map()
    const { plugins } = pluginDirectory.parse(await response.json())
    return new Map(plugins.map(({ urls }) => [urls.github, { capgo: urls.capgo, docs: urls.docs }]))
  } catch {
    return new Map()
  }
}

export async function callPublicTool(params: unknown, requestUrl: string, fetchImpl: typeof fetch, cache?: Cache, assets?: AssetFetcher) {
  const command = commands.safeParse(params)
  if (!command.success) return textResult({ error: 'Unknown public tool or invalid arguments', details: z.prettifyError(command.error) }, true)
  switch (command.data.name) {
    case 'capgo_search_docs': {
      try {
        return textResult(await searchDocs(command.data.arguments.query, command.data.arguments.limit, requestUrl, fetchImpl, cache))
      } catch {
        return textResult({ error: 'docs_search_unavailable', message: 'Try again later or browse https://capgo.app/docs/.' }, true)
      }
    }
    case 'capgo_list_plugins': {
      const { query, category, offset, limit } = command.data.arguments
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
      const pages = await loadPluginPages(requestUrl, assets)
      const matches = actions.filter(
        (plugin) => (!category || plugin.category === category) && terms.every((term) => `${plugin.name} ${plugin.title} ${plugin.description}`.toLowerCase().includes(term)),
      )
      return textResult({
        registryCount: pluginCount,
        total: matches.length,
        offset,
        nextOffset: offset + limit < matches.length ? offset + limit : null,
        categories: pluginCategories,
        plugins: matches.slice(offset, offset + limit).map(({ name, title, description, category, href }) => ({
          package: name,
          title,
          description,
          category,
          repository: href,
          url: pages.get(href)?.capgo,
          docs: pages.get(href)?.docs,
        })),
      })
    }
    case 'capgo_start_signup':
      return textResult({
        status: 'awaiting_user',
        url: 'https://capgo.app/register/?utm_source=mcp&utm_medium=assistant',
        nextStep: 'Show this link to the user. They enter their email and password, complete verification and submit in their browser. No account has been created yet.',
      })
    case 'capgo_list_free_tools':
      return textResult({
        tools: toolCatalog.map((tool) => ({ name: tool.name, description: tool.summary, url: `https://capgo.app/${tool.href}/`, instructions: guidance[tool.slug] })),
      })
  }
}
