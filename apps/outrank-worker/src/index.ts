interface Env {
  OUTRANK_ACCESS_TOKEN?: string
  PERSONAL_ACCESS_TOKEN?: string
  GITHUB_OWNER: string
  GITHUB_REPO: string
  GITHUB_EVENT_TYPE?: string
}

interface OutrankArticle {
  id?: string
  title?: string
  content_markdown?: string
  content_html?: string
  meta_description?: string
  created_at?: string
  image_url?: string
  slug?: string
  tags?: unknown
}

interface OutrankPayload {
  event_type?: string
  timestamp?: string
  data?: {
    article?: OutrankArticle
    articles?: OutrankArticle[]
  }
}

const DEFAULT_GITHUB_EVENT_TYPE = 'outrank_publish_articles'
const MAX_REPOSITORY_DISPATCH_BYTES = 65_000
const MAX_WEBHOOK_REQUEST_BYTES = 1_000_000
const GITHUB_DISPATCH_TIMEOUT_MS = 15_000
const SUPPORTED_OUTRANK_EVENT_TYPES = new Set(['publish_articles', 'update_article'])
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS,
  })
}

function bearerToken(request: Request): string {
  const header = request.headers.get('authorization') || ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match?.[1]?.trim() || ''
}

async function secureEqual(left: string, right: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [leftHash, rightHash] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(left)), crypto.subtle.digest('SHA-256', encoder.encode(right))])
  const leftBytes = new Uint8Array(leftHash)
  const rightBytes = new Uint8Array(rightHash)
  let difference = 0

  for (let index = 0; index < leftBytes.length; index += 1) {
    difference |= leftBytes[index] ^ rightBytes[index]
  }

  return difference === 0
}

function isSupportedEventType(eventType: string | undefined): boolean {
  return typeof eventType === 'string' && SUPPORTED_OUTRANK_EVENT_TYPES.has(eventType)
}

function payloadArticles(payload: OutrankPayload): OutrankArticle[] {
  if (Array.isArray(payload.data?.articles)) return payload.data.articles
  if (payload.data?.article && typeof payload.data.article === 'object') return [payload.data.article]
  return []
}

function validatePayload(payload: unknown): payload is OutrankPayload {
  if (!payload || typeof payload !== 'object') return false

  const candidate = payload as OutrankPayload
  if (!isSupportedEventType(candidate.event_type)) return false

  const articles = payloadArticles(candidate)
  if (articles.length === 0) return false

  return articles.every(
    (article) =>
      typeof article?.title === 'string' && article.title.trim().length > 0 && typeof article?.content_markdown === 'string' && article.content_markdown.trim().length > 0,
  )
}

function normalizePayload(payload: OutrankPayload): OutrankPayload {
  return {
    event_type: payload.event_type,
    timestamp: payload.timestamp,
    data: {
      articles: payloadArticles(payload).map((article) => ({
        id: article.id,
        title: article.title,
        content_markdown: article.content_markdown,
        meta_description: article.meta_description,
        created_at: article.created_at,
        image_url: article.image_url,
        slug: article.slug,
        tags: Array.isArray(article.tags) ? article.tags.filter((tag) => typeof tag === 'string') : undefined,
      })),
    },
  }
}

async function readBoundedText(request: Request, maxBytes: number): Promise<{ status: 'ok'; text: string } | { status: 'too_large' } | { status: 'invalid' }> {
  const contentLengthHeader = request.headers.get('content-length')
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return { status: 'too_large' }
  }
  if (!request.body) {
    try {
      const text = await request.text()
      if (new TextEncoder().encode(text).byteLength > maxBytes) return { status: 'too_large' }
      return { status: 'ok', text }
    } catch {
      return { status: 'invalid' }
    }
  }
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {})
        return { status: 'too_large' }
      }
      chunks.push(value)
    }
  } catch {
    return { status: 'invalid' }
  }
  const merged = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { status: 'ok', text: new TextDecoder().decode(merged) }
}

async function parsePayload(request: Request): Promise<{ status: 'ok'; payload: OutrankPayload } | { status: 'too_large' } | { status: 'invalid' }> {
  const raw = await readBoundedText(request, MAX_WEBHOOK_REQUEST_BYTES)
  if (raw.status !== 'ok') return raw
  try {
    const payload = JSON.parse(raw.text)
    if (!validatePayload(payload)) return { status: 'invalid' }
    return { status: 'ok', payload: normalizePayload(payload) }
  } catch {
    return { status: 'invalid' }
  }
}

async function dispatchToGithub(env: Env, payload: OutrankPayload): Promise<Response> {
  if (!env.PERSONAL_ACCESS_TOKEN) return jsonResponse({ error: 'missing_personal_access_token' }, 500)

  const dispatchBody = JSON.stringify({
    event_type: env.GITHUB_EVENT_TYPE || DEFAULT_GITHUB_EVENT_TYPE,
    client_payload: payload,
  })

  if (new TextEncoder().encode(dispatchBody).byteLength > MAX_REPOSITORY_DISPATCH_BYTES) {
    return jsonResponse({ error: 'payload_too_large_for_repository_dispatch' }, 413)
  }

  try {
    const response = await fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/dispatches`, {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${env.PERSONAL_ACCESS_TOKEN}`,
        'content-type': 'application/json',
        'user-agent': 'capgo-outrank-webhook',
        'x-github-api-version': '2022-11-28',
      },
      body: dispatchBody,
      signal: AbortSignal.timeout(GITHUB_DISPATCH_TIMEOUT_MS),
    })

    if (response.ok) return jsonResponse({ message: 'Outrank payload dispatched' }, 202)

    const details = await response.text()
    return jsonResponse(
      {
        error: 'github_dispatch_failed',
        status: response.status,
        details: details.slice(0, 500),
      },
      502,
    )
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error)
    console.error('GitHub repository_dispatch request failed', details)
    return jsonResponse(
      {
        error: 'github_dispatch_network_failure',
        details: details.slice(0, 500),
      },
      502,
    )
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return jsonResponse({ status: 'ok' })
    }

    if (url.pathname !== '/webhook' && url.pathname !== '/webhook/') return jsonResponse({ error: 'not_found' }, 404)
    if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405)
    if (!env.OUTRANK_ACCESS_TOKEN) return jsonResponse({ error: 'missing_outrank_access_token' }, 500)

    const tokenIsValid = await secureEqual(bearerToken(request), env.OUTRANK_ACCESS_TOKEN)
    if (!tokenIsValid) return jsonResponse({ error: 'invalid_access_token' }, 401)

    const parsed = await parsePayload(request)
    if (parsed.status === 'too_large') return jsonResponse({ error: 'payload_too_large' }, 413)
    if (parsed.status !== 'ok') return jsonResponse({ error: 'invalid_outrank_payload' }, 400)

    return dispatchToGithub(env, parsed.payload)
  },
}
