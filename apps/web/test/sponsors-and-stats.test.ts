import { describe, expect, it } from 'bun:test'
import { fetchLiveStats, parseLiveStatsPayload } from '../../../scripts/fetch-website-stats'
import { handleSponsors } from '../src/worker/index'

describe('handleSponsors resilience', () => {
  it('filters out private or deleted sponsor nodes without crashing and attaches a timeout signal', async () => {
    let seenSignal: AbortSignal | undefined
    const mockFetch = (async (input: RequestInfo | URL) => {
      if (input instanceof Request) {
        seenSignal = input.signal
      }
      return new Response(
        JSON.stringify({
          data: {
            riderx: {
              sponsorshipsAsMaintainer: {
                nodes: [
                  {
                    sponsorEntity: null,
                    isActive: true,
                    tier: { monthlyPriceInDollars: 50 },
                  },
                  {
                    sponsorEntity: {
                      login: '',
                      name: 'Missing Login',
                      url: 'https://github.com/example',
                      avatarUrl: 'https://avatars.example.com/1',
                    },
                    isActive: true,
                    tier: { monthlyPriceInDollars: 10 },
                  },
                  {
                    sponsorEntity: {
                      login: 'acme-dev',
                      name: 'Acme Dev',
                      url: 'https://github.com/acme-dev',
                      avatarUrl: 'https://avatars.example.com/2',
                    },
                    isActive: true,
                    tier: { monthlyPriceInDollars: 100 },
                  },
                ],
              },
            },
            capgo: {
              sponsorshipsAsMaintainer: {
                nodes: [
                  null,
                  {
                    sponsorEntity: {
                      login: 'example-org',
                      name: null,
                      url: 'https://github.com/example-org',
                      avatarUrl: 'https://avatars.example.com/3',
                    },
                    isActive: true,
                    tier: { monthlyPriceInDollars: 25 },
                  },
                ],
              },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const response = await handleSponsors(
      {
        ASSETS: { fetch: async () => new Response('not found', { status: 404 }) },
        PERSONAL_ACCESS_TOKEN: 'test-token',
      },
      mockFetch,
    )

    expect(response.status).toBe(200)
    expect(seenSignal).toBeDefined()
    expect(seenSignal?.aborted).toBe(false)

    const sponsors = (await response.json()) as Array<Record<string, unknown>>
    expect(sponsors).toEqual([
      {
        id: 'acme-dev',
        name: 'Acme Dev',
        imageUrl: 'https://avatars.example.com/2',
        url: 'https://github.com/acme-dev',
        tier: 'platinum',
      },
      {
        id: 'example-org',
        name: 'example-org',
        imageUrl: 'https://avatars.example.com/3',
        url: 'https://github.com/example-org',
        tier: 'silver',
      },
    ])
  })
})

describe('fetch-website-stats resilience', () => {
  it('rejects zero, negative, non-finite, or non-object payloads', () => {
    expect(parseLiveStatsPayload(null)).toBeNull()
    expect(parseLiveStatsPayload([])).toBeNull()
    expect(parseLiveStatsPayload({ apps: 0, updates: 1000 })).toBeNull()
    expect(parseLiveStatsPayload({ apps: 500, updates: 0 })).toBeNull()
    expect(parseLiveStatsPayload({ apps: -1, updates: 1000 })).toBeNull()
    expect(parseLiveStatsPayload({ apps: Number.NaN, updates: 1000 })).toBeNull()
    expect(parseLiveStatsPayload({ apps: 500, updates: Number.POSITIVE_INFINITY })).toBeNull()
    expect(parseLiveStatsPayload({ apps: '500', updates: 1000 })).toBeNull()

    const valid = parseLiveStatsPayload({ apps: 4200, updates: 12000000, stars: 950 })
    expect(valid).not.toBeNull()
    expect(valid?.apps).toBe(4200)
    expect(valid?.updates).toBe(12000000)
    expect(valid?.source).toBe('api')
  })

  it('catches network errors and returns null with an AbortSignal timeout configured', async () => {
    let seenSignal: AbortSignal | null | undefined
    const failingFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenSignal = init?.signal
      throw new Error('network down')
    }) as unknown as typeof fetch

    const result = await fetchLiveStats('https://api.capgo.app', failingFetch)
    expect(result).toBeNull()
    expect(seenSignal).toBeDefined()
  })

  it('returns null when live stats response is invalid JSON or non-positive numbers', async () => {
    const invalidJsonFetch = (async () => new Response('not json', { status: 200 })) as unknown as typeof fetch
    expect(await fetchLiveStats('https://api.capgo.app', invalidJsonFetch)).toBeNull()

    const zeroAppsFetch = (async () => new Response(JSON.stringify({ apps: 0, updates: 100 }), { status: 200 })) as unknown as typeof fetch
    expect(await fetchLiveStats('https://api.capgo.app', zeroAppsFetch)).toBeNull()
  })
})
