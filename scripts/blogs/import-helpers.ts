import { isGonePath } from '../../apps/shared/gonePaths'
import { resolveLegacyPathRedirect } from '../../apps/shared/legacyPathRedirects'
import { commonReplacements } from '../commonReplacements'

function normalizeHeading(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim()
}

function removeLeadingFrontmatter(content: string): string {
  const trimmed = content.trimStart()
  if (!trimmed.startsWith('---\n')) return content
  const closingIndex = trimmed.indexOf('\n---\n', 4)
  if (closingIndex === -1) return content
  return trimmed.slice(closingIndex + 5).replace(/^\n+/, '')
}

export function removeDuplicateTitle(content: string, title: string): string {
  const trimmedStart = content.trimStart()
  if (!trimmedStart.startsWith('# ')) return content
  const newlineIndex = trimmedStart.indexOf('\n')
  const headingLine = (newlineIndex === -1 ? trimmedStart : trimmedStart.slice(0, newlineIndex)).slice(2).trim()
  if (headingLine.toLowerCase() === title.trim().toLowerCase() || normalizeHeading(headingLine) === normalizeHeading(title)) {
    return newlineIndex === -1 ? '' : trimmedStart.slice(newlineIndex + 1).replace(/^\n+/, '')
  }
  return content
}

export function normalizeImportedMarkdown(content: string, title: string): string {
  const normalized = removeDuplicateTitle(removeLeadingFrontmatter(content.replaceAll('\r\n', '\n').replaceAll('\r', '\n')), title)
    .replace(/https:\/\/capgo\.app\/(de|en|es|fr|id|it|ja|ko|zh)\/([^)\s"'<>]+)/g, 'https://capgo.app/$2')
    .trim()

  return `${commonReplacements(normalized)}\n`
}

export function checkRetiredBlogSlug(slug: string, sourceLabel: string): boolean {
  const blogPath = `/blog/${slug}/`
  if (isGonePath(blogPath)) {
    console.warn(`Skipping ${sourceLabel} article "${slug}": path is permanently retired (410 Gone).`)
    return true
  }
  const legacyRedirect = resolveLegacyPathRedirect(blogPath)
  if (legacyRedirect) {
    console.warn(`Skipping ${sourceLabel} article "${slug}": path redirects to ${legacyRedirect}.`)
    return true
  }
  return false
}
