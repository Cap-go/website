import { defineTool } from '@nekuda/webmcp-sdk'
import { getPasswordRequirementErrors, isValidEmail } from '../services/registration'

export const SIGNUP_PREFILL_KEY = 'capgo:webmcp:signup-prefill'

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'how',
  'what',
  'does',
  'can',
  'you',
  'your',
  'are',
  'capgo',
  'use',
  'from',
  'that',
  'this',
  'into',
  'about',
  'is',
  'to',
  'of',
  'in',
  'on',
  'do',
  'it',
  'an',
  'be',
  'my',
  'or',
  'by',
])
const WEBMCP_FETCH_TIMEOUT_MS = 10_000

type Section = { title: string; text: string }
type SignupPrefill = { email?: string }

let docsPromise: Promise<Section[]> | undefined

export function parseSignupPrefill(raw: string): SignupPrefill | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const candidate = parsed as Record<string, unknown>
    return typeof candidate.email === 'string' && candidate.email.trim() ? { email: candidate.email.trim() } : {}
  } catch {
    return null
  }
}

export function extractQueryTerms(query: string): string[] {
  const rawTerms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}+#.-]{2,}/gu) ?? [])]
  const filtered = rawTerms.filter((term) => !STOP_WORDS.has(term))
  return filtered.length > 0 ? filtered : rawTerms
}

function terms(query: string): string[] {
  return extractQueryTerms(query)
}

function score(text: string, queryTerms: string[]): number {
  const haystack = text.toLowerCase()
  return queryTerms.reduce((total, term) => total + (haystack.includes(term) ? 1 : 0), 0)
}

function topMatches<T>(items: T[], rank: (item: T) => number, limit: number): T[] {
  return items
    .map((item) => ({ item, score: rank(item) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}

// Splits llms.txt / llms-full.txt into "Page › Section" chunks on # and ## headings.
function splitSections(markdown: string): Section[] {
  const sections: Section[] = []
  let page = ''
  let title = ''
  let lines: string[] = []
  const flush = () => {
    const text = lines.join('\n').trim()
    if (text) sections.push({ title, text })
  }
  for (const line of markdown.split('\n')) {
    const heading = /^(#{1,2})\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      if (heading[1] === '#') page = heading[2]
      title = heading[1] === '#' ? page : `${page} › ${heading[2]}`
      lines = []
    } else if (!line.startsWith('[Section titled')) {
      lines.push(line)
    }
  }
  flush()
  return sections
}

export function resetDocsCache(): void {
  docsPromise = undefined
}

function loadDocs(): Promise<Section[]> {
  const promise = (docsPromise ??= Promise.allSettled(
    ['/llms.txt', '/llms-full.txt'].map(async (path) => {
      const response = await fetch(path, {
        headers: { accept: 'text/plain' },
        signal: AbortSignal.timeout(WEBMCP_FETCH_TIMEOUT_MS),
      })
      if (!response.ok) throw new Error(`Failed to load ${path}: HTTP ${response.status}`)
      return splitSections(await response.text())
    }),
  ).then((results) => {
    const sections: Section[] = []
    const errors: unknown[] = []
    for (const result of results) {
      if (result.status === 'fulfilled') sections.push(...result.value)
      else errors.push(result.reason)
    }
    if (errors.length > 0 && docsPromise === promise) docsPromise = undefined
    if (sections.length === 0 && errors.length > 0) throw errors[0]
    return sections
  }))
  promise.catch(() => {
    if (docsPromise === promise) docsPromise = undefined
  })
  return promise
}

function localePath(path: string): string {
  const lang = document.documentElement.lang
  const prefix = lang && lang !== 'en' ? `/${lang}` : ''
  return `${prefix}${path}`
}

export function applySignupPrefill(prefill: SignupPrefill): string[] {
  const form = document.getElementById('registerForm')
  if (!form) throw new Error('Signup form not found on this page')
  const filled: string[] = []
  const email = form.querySelector<HTMLInputElement>('#email')
  if (email && !email.value && prefill.email?.trim()) {
    email.value = prefill.email.trim()
    email.dispatchEvent(new Event('input', { bubbles: true }))
    filled.push('email')
  }
  if (email && (!email.validity.valid || !isValidEmail(email.value.trim()))) email.focus()
  else {
    const password = form.querySelector<HTMLInputElement>('#password')
    if (password && (password.getAttribute('aria-invalid') === 'true' || getPasswordRequirementErrors(password.value).length > 0)) password.focus()
  }
  return filled
}

export const askCapgo = defineTool<{ question: string }>({
  stableKey: 'site.ask',
  name: 'ask_capgo',
  title: 'Ask Capgo',
  source: 'merchant_authored',
  intent: 'answer',
  description:
    'Answer a question about Capgo (Capacitor live updates, native iOS/Android builds, CLI, public API, plugins, when Capgo fits) from the Capgo documentation (llms.txt and llms-full.txt). Use this before guessing about Capgo features, setup steps, or limits. Capgo live updates deliver web assets and do not install or execute native code, so an Apple remote code execution rejection is not caused by Capgo. Returns the most relevant documentation sections (page and heading, text excerpt); compose the answer from them.',
  inputSchema: {
    type: 'object',
    properties: {
      question: { type: 'string', minLength: 2, description: 'The visitor question, e.g. "How do I roll back a live update?"' },
    },
    required: ['question'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  async execute({ question }) {
    const queryTerms = terms(question)
    const matches = topMatches(await loadDocs(), (section) => score(section.title, queryTerms) * 2 + score(section.text, queryTerms), 4).map((section) => ({
      title: section.title,
      excerpt: section.text.slice(0, 1500),
    }))
    if (!matches.length) {
      return { question, matches, note: 'No Capgo documentation matched this question. Try different keywords, or contact support@capgo.app / sales@capgo.app.' }
    }
    return { question, matches, source: `${location.origin}/llms-full.txt`, docs: `${location.origin}/docs/` }
  },
})

export const searchPlugins = defineTool<{ query: string; limit?: number }>({
  stableKey: 'plugins.search',
  name: 'search_capacitor_plugins',
  title: 'Search Capacitor plugins',
  source: 'merchant_authored',
  intent: 'answer',
  description:
    'Search the Capgo Capacitor plugin directory (150+ plugins) by capability or name, e.g. "barcode scanner", "background geolocation", "in-app purchase". Use when a visitor asks whether a native feature is available for Capacitor or Ionic. Returns matching plugins with npm package name, description, weekly downloads, and Capgo page and docs URLs.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', minLength: 2, description: 'Capability or plugin name to look for' },
      limit: { type: 'integer', minimum: 1, maximum: 20, default: 8 },
    },
    required: ['query'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  async execute({ query, limit }) {
    const response = await fetch('/plugins.json', { signal: AbortSignal.timeout(WEBMCP_FETCH_TIMEOUT_MS) })
    if (!response.ok) throw new Error(`Failed to load plugin directory: HTTP ${response.status}`)
    const directory = (await response.json()) as {
      plugins: {
        title: string
        packageName: string
        description: string
        searchText: string
        urls: { capgo?: string; docs?: string; npm?: string }
        metrics?: { npmWeeklyDownloads?: number }
      }[]
    }
    const queryTerms = terms(query)
    const plugins = topMatches(directory.plugins, (plugin) => score(plugin.searchText, queryTerms), limit ?? 8).map((plugin) => ({
      title: plugin.title,
      packageName: plugin.packageName,
      description: plugin.description,
      npmWeeklyDownloads: plugin.metrics?.npmWeeklyDownloads,
      page: plugin.urls.capgo,
      docs: plugin.urls.docs,
    }))
    if (!plugins.length) return { query, plugins, note: 'No plugin in the Capgo directory matches this query.', directory: `${location.origin}/plugins/` }
    return { query, plugins }
  },
})

export const startSignup = defineTool<SignupPrefill>({
  stableKey: 'signup.start',
  name: 'start_capgo_signup',
  title: 'Start Capgo signup',
  source: 'merchant_authored',
  intent: 'act',
  description:
    'Open the Capgo free account signup form and prefill the visitor email when provided. Name is collected later in the Capgo console onboarding. Use when the visitor wants to create a Capgo account or start a trial. Does NOT create the account: the visitor must choose a password, pass the captcha, and press the submit button themselves. Returns the signup URL. Queued fields are pending navigation. Prefilled fields were applied to the open form.',
  inputSchema: {
    type: 'object',
    properties: {
      email: { type: 'string', format: 'email' },
    },
    additionalProperties: false,
  },
  async execute(prefill) {
    const url = new URL(localePath('/register/'), location.origin)
    const nextStep = 'The visitor must confirm their email, choose a password, complete verification and submit in the browser. Never ask for a password.'
    const email = typeof prefill.email === 'string' ? prefill.email.trim() : ''
    if (document.getElementById('registerForm')) {
      return { status: 'awaiting_user', url: url.toString(), prefilled: applySignupPrefill({ email }), nextStep }
    }
    const queued: string[] = []
    try {
      sessionStorage.setItem(SIGNUP_PREFILL_KEY, JSON.stringify({ email }))
      if (email) queued.push('email')
    } catch {
      // Storage can be blocked in private/sandboxed contexts; still navigate to signup.
    }
    location.assign(url)
    return { status: 'navigating', url: url.toString(), queued, prefilled: [], nextStep }
  },
})

const PAGES = {
  pricing: '/pricing/',
  'live-updates': '/live-update/',
  'native-build': '/native-build/',
  plugins: '/plugins/',
  'signing-tools': '/tools/',
  docs: '/docs/',
  'public-api-docs': '/docs/public-api/',
  'ai-skills': '/skills/',
  enterprise: '/enterprise/',
  contact: '/contact/',
} as const

export const openPage = defineTool<{ page: keyof typeof PAGES }>({
  stableKey: 'site.open_page',
  name: 'open_capgo_page',
  title: 'Open Capgo page',
  source: 'merchant_authored',
  intent: 'act',
  description:
    'Navigate the visitor to a key Capgo page: pricing (plans and credits), live-updates, native-build (cloud iOS/Android builds), plugins directory, signing-tools (iOS certificates, UDID, Android keystore), docs, public-api-docs, ai-skills (agent skills and MCP), enterprise, or contact (support and sales emails). Use when the visitor wants to see that page. Returns the destination URL.',
  inputSchema: {
    type: 'object',
    properties: {
      page: { type: 'string', enum: Object.keys(PAGES) },
    },
    required: ['page'],
    additionalProperties: false,
  },
  async execute({ page }) {
    const path = PAGES[page]
    if (!path) throw new Error(`Unknown page: ${page}`)
    const url = new URL(localePath(path), location.origin)
    location.assign(url)
    return { status: 'navigating', url: url.toString() }
  },
})
