#!/usr/bin/env bun

/**
 * Snapshots the remote data that static pages render (plans, credits, store rankings,
 * GitHub sponsors, GitHub releases for /feed.xml) into apps/web/src/data/*.json.
 * The nightly refresh-site-data workflow runs this; builds only read the JSON files,
 * so a deploy never waits on (or breaks because of) a third-party API.
 *
 * Run with: bun run fetch:build-data
 * Each source keeps its previous snapshot when it fails; the script exits 1 if any failed.
 */

import { collectGithubReleaseRssItems } from '../apps/web/src/lib/unifiedRss'
import keys from '../configs.json'

const DATA_DIR = new URL('../apps/web/src/data/', import.meta.url).pathname
const BASE_API_URL = (process.env.PUBLIC_BASE_API_URL || `https://api.${keys.base_domain.prod}`).trim().replace(/\/$/, '')
const GITHUB_TOKEN = process.env.PERSONAL_ACCESS_TOKEN
const TIMEOUT_MS = 30_000

// Page key -> store_top mode query value (undefined = default Capacitor ranking).
const STORE_TOP_MODES: Record<string, string | undefined> = {
  capacitor: undefined,
  capgo: 'capgo',
  cordova: 'cordova',
  flutter: 'flutter',
  kotlin: 'kotlin',
  nativeScript: 'nativeScript',
  reactNative: 'reactNative',
}

const SPONSORSHIP_FIELDS = `
  sponsorshipsAsMaintainer(first: 100) {
    nodes {
      sponsorEntity {
        ... on User { login name url avatarUrl }
        ... on Organization { login name url avatarUrl }
      }
      isActive
      tier { monthlyPriceInDollars }
    }
  }
`

async function getJson<T>(url: string, init: RequestInit = {}, fetcher: typeof fetch = fetch): Promise<T> {
  const response = await fetcher(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`)
  return (await response.json()) as T
}

export async function fetchPlans(fetcher: typeof fetch = fetch) {
  const plans = await getJson<unknown[]>(`${BASE_API_URL}/private/plans`, {}, fetcher)
  if (!Array.isArray(plans) || plans.length === 0) throw new Error('plans response is empty')
  return plans
}

export async function fetchCredits(fetcher: typeof fetch = fetch) {
  const credits = await getJson<unknown[]>(`${BASE_API_URL}/private/credits`, {}, fetcher)
  if (!Array.isArray(credits) || credits.length === 0) throw new Error('credits response is empty')
  // Bandwidth is unlimited on every plan: it is never billed, so its legacy credit tiers are not public pricing.
  const filtered = credits.filter((credit) => (credit as { type?: string }).type !== 'bandwidth')
  if (filtered.length === 0) throw new Error('credits response is empty after filtering bandwidth')
  return filtered
}

export async function fetchStoreTop(fetcher: typeof fetch = fetch) {
  const entries = await Promise.all(
    Object.entries(STORE_TOP_MODES).map(async ([key, mode]) => {
      const url = `${BASE_API_URL}/private/store_top${mode ? `?mode=${mode}` : ''}`
      // usage comes back as a number or a numeric string depending on the mode.
      const data = await getJson<{ apps?: unknown[]; usage?: number | string | null }>(url, {}, fetcher)
      const rawUsage = data.usage
      const usage = typeof rawUsage === 'number' ? rawUsage : typeof rawUsage === 'string' && rawUsage.trim() !== '' ? Number(rawUsage) : Number.NaN
      if (!Array.isArray(data.apps) || data.apps.length === 0 || !Number.isFinite(usage) || usage <= 0) {
        throw new Error(`${url} returned an unexpected shape`)
      }
      // Keep only the fields the top_*_app pages render; the store summaries would bloat the nightly diff.
      const apps = data.apps.map(({ url, title, icon, installs, category }: any) => ({ url, title, icon, installs, category }))
      return [key, { apps, usage }] as const
    }),
  )
  return Object.fromEntries(entries)
}

async function fetchSponsors() {
  if (!GITHUB_TOKEN) throw new Error('PERSONAL_ACCESS_TOKEN is required to fetch GitHub sponsors')
  const query = `query { riderx: user(login: "riderx") { ${SPONSORSHIP_FIELDS} } capgo: organization(login: "Cap-go") { ${SPONSORSHIP_FIELDS} } }`
  const data = await getJson<any>('https://api.github.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GITHUB_TOKEN}` },
    body: JSON.stringify({ query }),
  })
  if (data.errors) throw new Error(`GitHub GraphQL errors: ${JSON.stringify(data.errors)}`)
  const nodes = [...(data?.data?.riderx?.sponsorshipsAsMaintainer?.nodes ?? []), ...(data?.data?.capgo?.sponsorshipsAsMaintainer?.nodes ?? [])]
  const tierOf = (price: number) => (price >= 100 ? 'platinum' : price >= 50 ? 'gold' : price >= 25 ? 'silver' : 'baker')
  return nodes
    .filter((node) => node?.sponsorEntity?.login)
    .map((node) => ({
      id: node.sponsorEntity.login,
      name: node.sponsorEntity.name || node.sponsorEntity.login,
      imageUrl: node.sponsorEntity.avatarUrl,
      url: node.sponsorEntity.url,
      tier: tierOf(node?.tier?.monthlyPriceInDollars ?? 0),
    }))
}

async function fetchGithubReleases() {
  const items = await collectGithubReleaseRssItems()
  if (items.length === 0) throw new Error('no GitHub releases fetched (rate limited or offline?)')
  return items.map((item) => ({ ...item, pubDate: item.pubDate.toISOString() }))
}

// Optional sources only warn on failure: the sponsors query needs a token with the read:user scope.
const OPTIONAL_SOURCES = new Set(['github-sponsors.json'])

const SOURCES: Record<string, () => Promise<unknown>> = {
  'capgo-plans.json': fetchPlans,
  'capgo-credits.json': fetchCredits,
  'store-top.json': fetchStoreTop,
  'github-sponsors.json': fetchSponsors,
  'github-releases.json': fetchGithubReleases,
}

if (import.meta.main) {
  const results = await Promise.allSettled(
    Object.entries(SOURCES).map(async ([file, fetchSource]) => {
      const data = await fetchSource()
      await Bun.write(`${DATA_DIR}${file}`, `${JSON.stringify(data, null, 2)}\n`)
      console.log(`Updated ${file}`)
    }),
  )

  let failed = false
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') return
    const file = Object.keys(SOURCES)[index]
    console.error(`Kept previous snapshot for ${file}: ${result.reason}`)
    if (!OPTIONAL_SOURCES.has(file)) failed = true
  })
  if (failed) process.exit(1)
}
