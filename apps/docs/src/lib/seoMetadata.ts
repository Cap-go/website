import { pluginNames } from '../config/sidebar.mjs'

const normalize = (value: string) => value.replace(/\s+/g, ' ').trim()
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

const TRAILING_PUNCTUATION = new Set([' ', '\t', ',', '.', ':', ';', '-', '–', '—'])

function trimTrailingTitlePunctuation(value: string): string {
  let end = value.length
  while (end > 0 && TRAILING_PUNCTUATION.has(value[end - 1])) {
    end -= 1
  }
  return value.slice(0, end)
}

const PLUGIN_SUBPAGE_META: Record<
  string,
  {
    titleSuffix: string
    fallbackDescription: (name: string) => string
  }
> = {
  'getting-started': {
    titleSuffix: 'Setup',
    fallbackDescription: (name) =>
      `Install and configure the ${name} plugin for Capacitor. Follow the setup instructions and usage examples to integrate it into your app.`,
  },
  ios: {
    titleSuffix: 'iOS Setup',
    fallbackDescription: (name) => `Configure iOS permissions, entitlements, and native project settings for the ${name} Capacitor plugin.`,
  },
  android: {
    titleSuffix: 'Android Setup',
    fallbackDescription: (name) => `Configure Android permissions, Gradle dependencies, and manifest entries for the ${name} Capacitor plugin.`,
  },
  debugging: {
    titleSuffix: 'Debugging',
    fallbackDescription: (name) => `Troubleshoot and debug common iOS and Android issues with the ${name} Capacitor plugin.`,
  },
}

const PLUGIN_SUBPAGE_PATTERN = /^\/docs\/plugins\/([^/]+)\/(getting-started|ios|android|debugging)\/?$/

export function pluginSetupMetadata(pathname: string, description: string, brand = 'Capgo'): { title: string; description: string } | null {
  const match = PLUGIN_SUBPAGE_PATTERN.exec(pathname)
  if (!match) return null
  const name = pluginNames.get(match[1])
  if (!name) return null
  const subpage = PLUGIN_SUBPAGE_META[match[2]]
  const title = `${name} Capacitor Plugin: ${subpage.titleSuffix} | ${brand}`
  const summary = normalize(description)
  // Keep useful page-specific copy. Short placeholders need setup context, not
  // the unrelated site-wide live-update advertising that used to be appended.
  const text = summary.length >= 80 ? summary : subpage.fallbackDescription(name)
  return { title, description: truncateDescription(text) }
}

export function buildDocSeoTitle(input: string, basePath: string, brand = 'Capgo'): string {
  const maxLength = 60
  const separator = ' | '
  const maxCoreLength = maxLength - separator.length - brand.length

  let core = normalize(input)
  const escapedBrand = escapeRegExp(brand)
  const brandPrefix = new RegExp(String.raw`^${escapedBrand}\s*[|\-–—:]\s*`, 'i')
  const brandSuffix = new RegExp(String.raw`\s*[|\-–—:]\s*${escapedBrand}\s*$`, 'i')
  core = normalize(core.replace(brandPrefix, '').replace(brandSuffix, ''))

  const sectionDescriptor = (() => {
    if (basePath.startsWith('/docs/cli/')) return 'CLI Docs'
    if (basePath.startsWith('/docs/builder/')) return 'Builder Docs'
    if (basePath.startsWith('/docs/ai/')) return 'AI & MCP Docs'
    if (basePath.startsWith('/docs/public-api/')) return 'Public API Docs'
    if (basePath.startsWith('/docs/plugins/')) return 'Capacitor Plugin Docs'
    if (basePath.startsWith('/docs/webapp/')) return 'Web App Docs'
    return 'Capgo Docs'
  })()

  if (core.length > 0 && !core.toLowerCase().includes('docs') && !core.toLowerCase().includes('documentation')) {
    const expanded = `${core} - ${sectionDescriptor}`
    if (expanded.length <= maxCoreLength) {
      core = expanded
    }
  }

  if (core.length > maxCoreLength) {
    const limit = core.slice(0, Math.max(0, maxCoreLength - 1))
    const boundary = limit.lastIndexOf(' ')
    const truncated = trimTrailingTitlePunctuation(boundary >= maxCoreLength * 0.6 ? limit.slice(0, boundary) : limit)
    core = truncated ? `${truncated}…` : core.slice(0, maxCoreLength)
  }

  if (!core) core = brand
  return `${core}${separator}${brand}`
}

export function truncateDescription(value: string, maxLength = 159): string {
  const text = normalize(value)
  if (text.length <= maxLength) return text
  const limit = text.slice(0, maxLength - 1)
  const boundary = limit.lastIndexOf(' ')
  return `${trimTrailingTitlePunctuation(boundary >= maxLength * 0.65 ? limit.slice(0, boundary) : limit)}…`
}
