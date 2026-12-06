#!/usr/bin/env bun

/**
 * Fetches Capgo global stats from the production API and saves to a JSON file.
 * GitHub stars for capacitor-updater are merged from github-stars.json when available.
 * Run with: bun run fetch:website-stats
 * Refresh with: WEBSITE_STATS_REFRESH=true bun run fetch:website-stats
 */

import { getGitHubStars } from '../apps/web/src/services/github'
import keys from '../configs.json'

const REFRESH_STATS = process.env.WEBSITE_STATS_REFRESH === 'true'
const OUTPUT_PATH = new URL('../apps/web/src/data/website-stats.json', import.meta.url).pathname
const CAPACITOR_UPDATER_URL = 'https://github.com/Cap-go/capacitor-updater/'
const DEFAULT_API_URL = `https://api.${keys.base_domain.prod}`

export type WebsiteStatsData = {
  apps: number
  updates: number
  stars: number
  fetchedAt: string
  source: 'api' | 'cache'
}

const readCachedStats = async (): Promise<WebsiteStatsData | null> => {
  try {
    const file = Bun.file(OUTPUT_PATH)
    if (!(await file.exists())) return null
    return (await file.json()) as WebsiteStatsData
  } catch (error) {
    console.warn('Could not read website stats cache:', error)
    return null
  }
}

const resolveStars = (apiStars?: number) => {
  const repoStars = getGitHubStars(CAPACITOR_UPDATER_URL)
  return Math.max(apiStars ?? 0, repoStars ?? 0)
}

export function parseLiveStatsPayload(data: unknown): WebsiteStatsData | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null
  }
  const record = data as Partial<WebsiteStatsData>
  if (
    typeof record.apps !== 'number' ||
    !Number.isFinite(record.apps) ||
    record.apps <= 0 ||
    typeof record.updates !== 'number' ||
    !Number.isFinite(record.updates) ||
    record.updates <= 0
  ) {
    return null
  }

  const apiStars = typeof record.stars === 'number' && Number.isFinite(record.stars) && record.stars > 0 ? record.stars : undefined
  return {
    apps: record.apps,
    updates: record.updates,
    stars: resolveStars(apiStars),
    fetchedAt: new Date().toISOString(),
    source: 'api',
  }
}

export const fetchLiveStats = async (baseApiUrl: string, fetchImpl: typeof fetch = fetch): Promise<WebsiteStatsData | null> => {
  try {
    const response = await fetchImpl(`${baseApiUrl.replace(/\/$/, '')}/private/website_stats`, {
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) {
      console.warn(`Failed to fetch website stats: HTTP ${response.status}`)
      return null
    }

    const data: unknown = await response.json()
    const parsed = parseLiveStatsPayload(data)
    if (!parsed) {
      console.warn('Website stats response is missing valid positive numeric fields')
      return null
    }

    return parsed
  } catch (error) {
    console.warn('Failed to fetch website stats:', error)
    return null
  }
}

async function main() {
  const baseApiUrl = (process.env.PUBLIC_BASE_API_URL || DEFAULT_API_URL).trim().replace(/\/$/, '')
  const cached = await readCachedStats()

  if (!REFRESH_STATS) {
    if (cached) {
      console.log(`Using cached website stats from ${cached.fetchedAt}. Set WEBSITE_STATS_REFRESH=true to refresh from ${baseApiUrl}.`)
      return
    }

    console.warn('Website stats cache is missing. Set WEBSITE_STATS_REFRESH=true to fetch from the API.')
    return
  }

  console.log(`Fetching website stats from ${baseApiUrl}...`)
  const live = await fetchLiveStats(baseApiUrl)

  if (!live) {
    if (cached) {
      console.warn('Live fetch failed. Keeping existing website-stats.json cache.')
      process.exitCode = 1
      return
    }

    throw new Error('Could not fetch website stats and no cache exists.')
  }

  await Bun.write(OUTPUT_PATH, `${JSON.stringify(live, null, 2)}\n`)

  console.log(`Saved website stats to ${OUTPUT_PATH}`)
  console.log(`  apps: ${live.apps.toLocaleString()}`)
  console.log(`  updates: ${live.updates.toLocaleString()}`)
  console.log(`  stars: ${live.stars.toLocaleString()}`)
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
