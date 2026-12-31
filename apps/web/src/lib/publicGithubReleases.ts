export const GITHUB_RELEASES_PATH = '/github-releases.json'
// GitHub releases change a few times a day at most; one refresh per day is enough for the homepage.
export const GITHUB_RELEASES_CACHE_TTL_SECONDS = 24 * 60 * 60
// Cap-go/capgo.app hosts both the platform (capgo-*) and CLI (cli-*) releases since the monorepo merge.
export const GITHUB_RELEASE_REPOS = ['Cap-go/capgo.app', 'Cap-go/capacitor-updater'] as const
export const GITHUB_RELEASE_LIMIT = 5

export type PublicGithubRelease = {
  repo: string
  tag: string
  url: string
  publishedAt: string
}

export type PublicGithubReleases = {
  updated_at: string
  releases: PublicGithubRelease[]
}

type GithubReleaseRow = {
  tag_name?: string
  html_url?: string
  published_at?: string | null
  draft?: boolean
  prerelease?: boolean
}

export type GithubReleasesOptions = {
  token?: string
  fetch?: typeof fetch
  now?: Date
}

export function normalizeGithubReleases(rows: Array<{ repo: string; data: GithubReleaseRow[] }>, limit = GITHUB_RELEASE_LIMIT): PublicGithubRelease[] {
  return rows
    .flatMap(({ repo, data }) =>
      (Array.isArray(data) ? data : []).flatMap((release) => {
        if (!release || release.draft || release.prerelease) return []
        const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : ''
        const url = typeof release.html_url === 'string' ? release.html_url.trim() : ''
        const publishedAt = typeof release.published_at === 'string' ? release.published_at.trim() : ''
        const publishedTime = Date.parse(publishedAt)
        if (!tag || !url || !Number.isFinite(publishedTime)) return []
        return [{ repo, tag, url, publishedAt, publishedTime }]
      }),
    )
    .sort((a, b) => b.publishedTime - a.publishedTime)
    .slice(0, limit)
    .map(({ repo, tag, url, publishedAt }) => ({ repo, tag, url, publishedAt }))
}

export async function getPublicGithubReleases(options: GithubReleasesOptions = {}): Promise<PublicGithubReleases> {
  const fetchImpl = options.fetch ?? fetch
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'capgo-website',
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
  }
  const settled = await Promise.allSettled(
    GITHUB_RELEASE_REPOS.map(async (repo) => {
      const response = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=${GITHUB_RELEASE_LIMIT}`, {
        headers,
        signal: AbortSignal.timeout(15_000),
      })
      if (!response.ok) throw new Error(`GitHub releases HTTP ${response.status} for ${repo}`)
      return { repo, data: (await response.json()) as GithubReleaseRow[] }
    }),
  )
  const rows: Array<{ repo: string; data: GithubReleaseRow[] }> = []
  let firstError: unknown
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      rows.push(outcome.value)
    } else if (firstError === undefined) {
      firstError = outcome.reason
    }
  }
  if (!rows.length) {
    throw firstError instanceof Error ? firstError : new Error('GitHub releases fetch failed')
  }
  const releases = normalizeGithubReleases(rows)
  if (!releases.length) throw new Error('GitHub returned no published releases')
  return { updated_at: (options.now ?? new Date()).toISOString(), releases }
}
