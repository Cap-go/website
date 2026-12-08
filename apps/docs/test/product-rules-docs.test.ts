import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { extractLastScript as extractAstroScript, FakeClassList } from '../../shared/test/fakeDom'

const docsRoot = resolve(import.meta.dir, '..')
const transpiler = new Bun.Transpiler({ loader: 'ts' })

function extractLastScript(relativePath: string): string {
  return extractAstroScript(docsRoot, relativePath)
}

type Listener = (event?: any) => any

class FakeNode {
  tagName = 'DIV'
  id = ''
  value = ''
  textContent = ''
  private _innerHTML = ''
  className = ''
  href = ''
  hidden = false
  disabled = false
  focused = false
  offsetHeight = 120
  style: Record<string, string> = {}
  attributes = new Map<string, string>()
  classList: FakeClassList
  listeners = new Map<string, Listener[]>()
  children: FakeNode[] = []
  parentNode: FakeNode | null = null
  onclick: Listener | null = null

  get innerHTML() {
    return this._innerHTML || this.textContent
  }

  set innerHTML(val: string) {
    this._innerHTML = val
    if (val === '') {
      this.children = []
      this.textContent = ''
    }
  }

  constructor(tag = 'DIV', classes: string[] = []) {
    this.tagName = tag.toUpperCase()
    this.classList = new FakeClassList(classes)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value))
    if (name === 'href') this.href = String(value)
  }

  hasAttribute(name: string) {
    return this.attributes.has(name)
  }

  appendChild(child: FakeNode) {
    child.parentNode = this
    this.children.push(child)
    return child
  }

  removeChild(child: FakeNode) {
    const idx = this.children.indexOf(child)
    if (idx >= 0) this.children.splice(idx, 1)
    child.parentNode = null
    return child
  }

  remove() {
    this.parentNode?.removeChild(this)
  }

  focus() {
    this.focused = true
  }

  select() {}

  contains(other: unknown): boolean {
    if (other === this) return true
    return this.children.some((child) => child.contains(other))
  }

  getBoundingClientRect() {
    return { bottom: 100 }
  }

  addEventListener(type: string, fn: Listener) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }

  async dispatch(type: string, event: Record<string, unknown> = { preventDefault() {}, stopPropagation() {} }) {
    if (type === 'click' && this.onclick) {
      await this.onclick(event)
    }
    const handlers = (this.listeners.get(type) ?? []).slice()
    for (const fn of handlers) {
      await fn(event)
    }
  }

  closest(_selector: string): FakeNode | null {
    return null
  }

  querySelector(_selector: string): FakeNode | null {
    return null
  }

  querySelectorAll(selector: string): FakeNode[] {
    if (selector === '.question-btn' || selector === '.framework-button') {
      return this.children
    }
    return []
  }
}

describe('ConditionalQuestionnaire clears stale step content when switching paths', () => {
  it('clears #step-3-content when switching from React -> Vite to JavaScript -> Head', async () => {
    const scriptSource = extractLastScript('src/components/ConditionalQuestionnaire.astro')

    const questionFlow = {
      q1: {
        type: 'framework_selector',
        question: 'Framework?',
        next: { react: 'q2_react_framework', js: 'q2_js_ts' },
      },
      q2_react_framework: {
        type: 'framework_buttons',
        question: 'React setup?',
        frameworks: [{ id: 'vite', name: 'Vite', icon: '/icons/vite.svg' }],
        next: { vite: 'q3_vite_react' },
      },
      q3_vite_react: {
        type: 'final',
        question: 'Place notifyAppReady',
        text: 'Vite instructions',
        code: { default: 'CapacitorUpdater.notifyAppReady(); // vite' },
      },
      q2_js_ts: {
        type: 'buttons',
        question: 'Script location?',
        answers: [{ id: 'head', text: 'In head', next: 'q3_script_type' }],
      },
      q3_script_type: {
        type: 'buttons',
        question: 'Script type?',
        answers: [{ id: 'defer', text: 'defer', next: 'q4_head_defer' }],
      },
      q4_head_defer: {
        type: 'final',
        question: 'Place notifyAppReady',
        text: 'Defer instructions',
        code: { default: 'CapacitorUpdater.notifyAppReady(); // defer' },
      },
    }

    const ids = ['step-2', 'step-2-question', 'step-2-buttons', 'step-3', 'step-3-question', 'step-3-buttons', 'step-3-content', 'step-4', 'step-4-question', 'step-4-content']
    const byId = new Map<string, FakeNode>(ids.map((id) => [id, new FakeNode()]))
    const docListeners = new Map<string, Listener[]>()
    const fakeDocument = {
      getElementById: (id: string) => byId.get(id) ?? null,
      createElement: (tag: string) => {
        const node = new FakeNode(tag)
        return node
      },
      addEventListener: (type: string, fn: Listener) => {
        const list = docListeners.get(type) ?? []
        list.push(fn)
        docListeners.set(type, list)
      },
    }

    const originalLog = console.log
    console.log = () => {}
    try {
      new Function('document', 'questionFlow', scriptSource)(fakeDocument, questionFlow)
      for (const fn of docListeners.get('DOMContentLoaded') ?? []) await fn()

      // Step 1: select React
      for (const fn of docListeners.get('frameworkSelected') ?? []) {
        await fn({ detail: { framework: 'react' } })
      }
      // Step 2: click Vite
      const reactButtons = byId.get('step-2-buttons')!.children
      expect(reactButtons).toHaveLength(1)
      await reactButtons[0].dispatch('click')
      expect(byId.get('step-3-content')!.innerHTML).toContain('Vite instructions')

      // Switch Step 1 to JavaScript -> must clear #step-3-content
      for (const fn of docListeners.get('frameworkSelected') ?? []) {
        await fn({ detail: { framework: 'js' } })
      }
      expect(byId.get('step-3-content')!.innerHTML).toBe('')

      // Click Head in Step 2 -> shows step 3 buttons without stale Vite snippet
      const jsButtons = byId.get('step-2-buttons')!.children
      await jsButtons[0].dispatch('click')
      expect(byId.get('step-3-buttons')!.children).toHaveLength(1)
      expect(byId.get('step-3-content')!.innerHTML).toBe('')
    } finally {
      console.log = originalLog
    }
  })
})

describe('CopyPage.astro scoped lookup, fetch timeout, and safe clipboard fallback', () => {
  it('uses container-scoped slug, passes AbortSignal.timeout(8000), preserves original label, and cleans up textarea on execCommand throw', async () => {
    const scriptSource = extractLastScript('src/components/doc/CopyPage.astro')

    const makeContainer = (slug: string) => {
      const container = new FakeNode('div', ['copy-page-container'])
      const toggleBtn = new FakeNode('button', ['copy-page-button'])
      toggleBtn.setAttribute('data-page-slug', slug)
      const copyBtn = new FakeNode('button', ['copy-markdown'])
      const title = new FakeNode('div', ['menu-item-title'])
      title.textContent = 'Copy page'
      const feedback = new FakeNode('span', ['copy-page-feedback'])

      copyBtn.closest = (sel: string) => (sel === '.copy-page-container' ? container : null)
      copyBtn.querySelector = (sel: string) => (sel === '.menu-item-title' ? title : null)
      container.querySelector = (sel: string) => {
        if (sel === '.copy-page-button') return toggleBtn
        if (sel === '.copy-page-feedback') return feedback
        return null
      }
      return { container, toggleBtn, copyBtn, title, feedback }
    }

    const first = makeContainer('docs/first-page')
    const second = makeContainer('docs/second-page')
    const body = new FakeNode('body')

    const fetchedUrls: string[] = []
    const seenSignals: Array<AbortSignal | undefined> = []
    let throwOnExecCommand = false
    let scheduledCb: (() => void) | undefined
    let clearedTimers = 0
    let timerId = 1

    const fakeWindow = {
      location: { origin: 'https://capgo.app', href: 'https://capgo.app/docs/second-page/' },
      setTimeout: (cb: () => void) => {
        scheduledCb = cb
        return timerId++
      },
      clearTimeout: () => {
        clearedTimers += 1
      },
      open: () => {},
    }

    const fakeDocument = {
      body,
      activeElement: null,
      createElement: (tag: string) => new FakeNode(tag),
      execCommand: () => {
        if (throwOnExecCommand) throw new Error('execCommand error')
        return true
      },
      addEventListener: () => {},
      querySelector: () => first.toggleBtn,
      querySelectorAll: (selector: string) => {
        if (selector === '.copy-markdown') return [first.copyBtn, second.copyBtn]
        return []
      },
    }

    const fakeFetch = async (url: string, init?: RequestInit) => {
      fetchedUrls.push(url)
      seenSignals.push(init?.signal ?? undefined)
      return new Response('# Second Page Markdown', { status: 200 })
    }

    const fakeNavigator = {
      clipboard: {
        writeText: async () => {
          throw new Error('clipboard blocked')
        },
      },
    }

    const translations = { copyPage: 'Copy page', copied: 'Copied', failedToCopy: 'Failed to copy' }
    const originalLog = console.log
    const originalError = console.error
    console.log = () => {}
    console.error = () => {}
    try {
      new Function('document', 'window', 'fetch', 'navigator', 'HTMLElement', 'translations', 'editUrl', 'markdownSourceUrl', scriptSource)(
        fakeDocument,
        fakeWindow,
        fakeFetch,
        fakeNavigator,
        FakeNode,
        translations,
        '',
        '',
      )

      // Click second container's copy button -> must fetch second container's slug, NOT first
      await second.copyBtn.dispatch('click')
      expect(fetchedUrls[0]).toBe('/docs/second-page.md')
      expect(seenSignals[0]).toBeDefined()
      expect(second.title.textContent).toBe('Copied')
      expect(second.copyBtn.disabled).toBe(false)
      expect(body.children).toHaveLength(0)

      // Rapid double-click while showing "Copied" and failing fallback -> removes textarea & restores "Copy page"
      throwOnExecCommand = true
      await second.copyBtn.dispatch('click')
      expect(clearedTimers).toBeGreaterThanOrEqual(1)
      expect(second.title.textContent).toBe('Failed to copy')
      expect(second.copyBtn.disabled).toBe(false)
      expect(body.children).toHaveLength(0)

      scheduledCb?.()
      expect(second.title.textContent).toBe('Copy page')
    } finally {
      console.log = originalLog
      console.error = originalError
    }
  })
})

describe('InstallPromptForAIPanel.astro clipboard behavior', () => {
  it('preserves original label across rapid clicks and shows Copy failed on error', async () => {
    const scriptSource = extractLastScript('src/components/doc/InstallPromptForAIPanel.astro').replace(/^\s*import\s+.*$/gm, '')
    const js = transpiler.transformSync(scriptSource)

    const panel = new FakeNode('section', ['ai-install-panel'])
    const code = new FakeNode('code')
    code.textContent = 'Install plugin prompt'
    const copyBtn = new FakeNode('button', ['ai-install-panel__copy'])
    copyBtn.textContent = 'Copy for AI'
    copyBtn.closest = (sel: string) => (sel === '.ai-install-panel' ? panel : null)
    panel.querySelector = (sel: string) => (sel === 'pre code' ? code : null)

    const activeTimers = new Map<number, () => void>()
    let clearedTimers = 0
    let timerId = 1
    const pendingResolvers: Array<{ resolve: () => void; reject: (err: Error) => void }> = []

    const fakeWindow = {
      setTimeout: (cb: () => void) => {
        const id = timerId++
        activeTimers.set(id, cb)
        return id
      },
      clearTimeout: (id: number) => {
        clearedTimers += 1
        activeTimers.delete(id)
      },
    }
    const fakeDocument = {
      querySelectorAll: (sel: string) => (sel === '.ai-install-panel__copy' ? [copyBtn] : []),
    }
    const fakeCopy = () =>
      new Promise<void>((resolve, reject) => {
        pendingResolvers.push({ resolve, reject })
      })

    new Function('document', 'window', 'HTMLElement', 'copyTextToClipboard', js)(fakeDocument, fakeWindow, FakeNode, fakeCopy)

    // Launch two overlapping clipboard attempts before either settles
    const firstClick = copyBtn.dispatch('click')
    const secondClick = copyBtn.dispatch('click')
    expect(pendingResolvers).toHaveLength(2)

    pendingResolvers[0].resolve()
    await firstClick
    expect(copyBtn.textContent).toBe('Copied')
    const firstTimerId = [...activeTimers.keys()][0]

    pendingResolvers[1].reject(new Error('blocked'))
    await secondClick
    expect(copyBtn.textContent).toBe('Copy failed')
    // Earlier timer must have been cancelled when second attempt completed
    expect(activeTimers.has(firstTimerId)).toBe(false)
    expect(clearedTimers).toBe(1)

    // Only the latest timer remains and restores the original label
    const remainingTimers = [...activeTimers.values()]
    expect(remainingTimers).toHaveLength(1)
    remainingTimers[0]()
    expect(copyBtn.textContent).toBe('Copy for AI')
  })
})

describe('LanguageSelect.astro outside click, Escape, aria-expanded, and live hash preservation', () => {
  it('syncs aria-expanded, closes on outside click and Escape, and preserves updated hash anchors', async () => {
    const scriptSource = extractLastScript('src/components/doc/LanguageSelect.astro')

    const locales = ['en', 'fr', 'de']
    const defaultLocale = 'en'
    const button = new FakeNode('button')
    button.id = 'language-menu-button'
    const menu = new FakeNode('div', ['hidden'])
    menu.id = 'language-menu'
    const items = new Map<string, FakeNode>()
    for (const loc of locales) {
      const a = new FakeNode('a')
      a.id = `language_${loc}`
      menu.appendChild(a)
      items.set(loc, a)
    }

    const byId = new Map<string, FakeNode>([
      ['language-menu-button', button],
      ['language-menu', menu],
      ...[...items.entries()].map(([loc, node]) => [`language_${loc}`, node] as const),
    ])

    const docListeners = new Map<string, Listener[]>()
    const docClickCaptureFlags: boolean[] = []
    const fakeWindow = {
      innerHeight: 800,
      location: {
        pathname: '/docs/webapp/setup/',
        search: '?tab=npm',
        hash: '',
        href: 'https://capgo.app/docs/webapp/setup/?tab=npm',
      },
    }
    const fakeDocument = {
      getElementById: (id: string) => byId.get(id) ?? null,
      addEventListener: (type: string, fn: Listener, options?: boolean | AddEventListenerOptions) => {
        const list = docListeners.get(type) ?? []
        list.push(fn)
        docListeners.set(type, list)
        if (type === 'click') {
          docClickCaptureFlags.push(typeof options === 'boolean' ? options : Boolean(options?.capture))
        }
      },
    }

    new Function('document', 'window', 'Node', 'locales', 'defaultLocale', scriptSource)(fakeDocument, fakeWindow, FakeNode, locales, defaultLocale)

    expect(button.getAttribute('aria-expanded')).toBe('false')

    // Simulate user navigating to a TOC anchor after initial load
    fakeWindow.location.hash = '#install-plugin'

    // Open menu -> syncs aria-expanded, does NOT call stopPropagation, and updates href with live hash
    let propagationStopped = false
    await button.dispatch('click', {
      stopPropagation() {
        propagationStopped = true
      },
    })
    expect(propagationStopped).toBe(false)
    expect(menu.classList.contains('hidden')).toBe(false)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(items.get('fr')!.getAttribute('href')).toBe('/fr/docs/webapp/setup/?tab=npm#install-plugin')

    // Outside click uses capture phase (so Copy Page stopPropagation does not leave menu open) and resets aria-expanded
    expect(docClickCaptureFlags).toContain(true)
    const outsideTarget = new FakeNode('div')
    for (const fn of docListeners.get('click') ?? []) {
      await fn({ target: outsideTarget })
    }
    expect(menu.classList.contains('hidden')).toBe(true)
    expect(button.getAttribute('aria-expanded')).toBe('false')

    // Re-open: already-handled Escape (defaultPrevented) must NOT close menu or steal focus
    button.focused = false
    await button.dispatch('click')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    for (const fn of docListeners.get('keydown') ?? []) {
      await fn({ key: 'Escape', defaultPrevented: true, preventDefault() {} })
    }
    expect(menu.classList.contains('hidden')).toBe(false)
    expect(button.focused).toBe(false)

    // Unhandled Escape closes menu and restores focus to toggle button
    for (const fn of docListeners.get('keydown') ?? []) {
      await fn({ key: 'Escape', defaultPrevented: false, preventDefault() {} })
    }
    expect(menu.classList.contains('hidden')).toBe(true)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.focused).toBe(true)

    // Update hash again and click language item -> computes live hash at click time
    fakeWindow.location.hash = '#step-3'
    await items.get('de')!.dispatch('click', { preventDefault() {} })
    expect(fakeWindow.location.href).toBe('/de/docs/webapp/setup/?tab=npm#step-3')
  })
})

describe('docs interactive components lifecycle and accessibility guards', () => {
  it('enforces readyState initialization, accessibility attributes, and serialized Mermaid rendering', () => {
    const expectations: Array<{ file: string; snippets: string[] }> = [
      {
        file: '../src/components/MermaidGraph.astro',
        snippets: ['saveOriginalContent()', 'renderGeneration', 'renderChain', 'startOnLoad: false', "document.readyState === 'loading'", 'catch (error)'],
      },
      {
        file: '../src/components/FrameworkSelector.astro',
        snippets: ['type="button"', 'aria-pressed="false"', "btn.setAttribute('aria-pressed', 'false')", "clickedButton.setAttribute('aria-pressed', 'true')", "document.readyState === 'loading'"],
      },
      {
        file: '../src/components/BuildCredentialsQuestionnaire.astro',
        snippets: ["button.type = 'button'", "button.setAttribute('aria-pressed', 'false')", "button.setAttribute('aria-pressed', 'true')", "document.readyState === 'loading'", 'bcqInitialized'],
      },
    ]

    for (const { file, snippets } of expectations) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8')
      for (const snippet of snippets) {
        expect(source).toContain(snippet)
      }
    }
  })

  it('FrameworkSelector binds click handlers and toggles aria-pressed when DOM is already complete', async () => {
    const scriptSource = transpiler.transformSync(extractLastScript('src/components/FrameworkSelector.astro'))
    const reactBtn = new FakeNode('button')
    reactBtn.setAttribute('data-framework', 'react')
    reactBtn.setAttribute('aria-pressed', 'false')
    const vueBtn = new FakeNode('button')
    vueBtn.setAttribute('data-framework', 'vue')
    vueBtn.setAttribute('aria-pressed', 'false')

    const dispatched: Array<{ type: string; detail: unknown }> = []
    const fakeDocument = {
      readyState: 'complete',
      querySelectorAll: (selector: string) => (selector === '.framework-button' ? [reactBtn, vueBtn] : []),
      addEventListener: () => {},
      dispatchEvent: (event: { type: string; detail: unknown }) => {
        dispatched.push(event)
        return true
      },
    }
    class FakeCustomEvent {
      type: string
      detail: unknown
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type
        this.detail = init?.detail
      }
    }

    new Function('document', 'CustomEvent', scriptSource)(fakeDocument, FakeCustomEvent)
    await vueBtn.dispatch('click', { currentTarget: vueBtn })
    expect(vueBtn.getAttribute('aria-pressed')).toBe('true')
    expect(reactBtn.getAttribute('aria-pressed')).toBe('false')
    expect(dispatched).toEqual([{ type: 'frameworkSelected', detail: { framework: 'vue' } }])
  })
})
