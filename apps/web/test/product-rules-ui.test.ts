import { canParse, compare, parse } from '@std/semver'
import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { extractLastScript as extractAstroScript, FakeClassList } from '../../shared/test/fakeDom'
import { formatPercent } from '../src/lib/formatPercent'
import { initDesktopMegaMenus } from '../src/scripts/header-mega-menus'

const webRoot = resolve(import.meta.dir, '..')
const transpiler = new Bun.Transpiler({ loader: 'ts' })

function extractLastScript(relativePath: string): string {
  return extractAstroScript(webRoot, relativePath)
}

type Listener = (event?: any) => any

class FakeDomElement {
  id = ''
  value = ''
  textContent = ''
  innerHTML = ''
  className = ''
  hidden = false
  checked = false
  disabled = false
  style: Record<string, string> = {}
  dataset: Record<string, string> = {}
  attributes = new Map<string, string>()
  classList: FakeClassList
  listeners = new Map<string, Listener[]>()
  children: FakeDomElement[] = []
  lastChild: FakeDomElement | null = null

  constructor(classes: string[] = []) {
    this.classList = new FakeClassList(classes)
  }

  hasAttribute(name: string) {
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      if (camel in this.dataset) return true
    }
    return this.attributes.has(name)
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      delete this.dataset[camel]
    }
  }

  focus() {
    this.focused = true
  }

  focused = false
  scrollTop = 0
  scrollHeight = 120
  href = ''
  target = ''

  getAttribute(name: string) {
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      if (camel in this.dataset) return this.dataset[camel]
    }
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value))
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      this.dataset[camel] = String(value)
    }
  }

  addEventListener(type: string, fn: Listener) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }

  async dispatch(type: string, event: Record<string, unknown> = {}) {
    const handlers = (this.listeners.get(type) ?? []).slice()
    for (const fn of handlers) {
      await fn(event)
    }
  }

  querySelector(_selector: string): FakeDomElement | null {
    return null
  }

  querySelectorAll(_selector: string): FakeDomElement[] {
    return []
  }

  replaceChildren(...nodes: FakeDomElement[]) {
    this.children = nodes
  }

  append(...nodes: FakeDomElement[]) {
    this.children.push(...nodes)
  }
}

describe('DistributionTargetChart Coyote Time and unreachable target selection', () => {
  it('does not overwrite partial/out-of-range input while typing, clamps on blur/change, and clears row highlight when unreachable', async () => {
    const scriptSource = extractLastScript('src/components/DistributionTargetChart.astro').replace(/^\s*import\s+.*$/gm, '')
    const js = transpiler.transformSync(scriptSource)

    const rowsData = [
      { id: 'ios-16', label: 'iOS 16', reach: 97.5 },
      { id: 'ios-17', label: 'iOS 17', reach: 92.0 },
    ]
    const versionSelect = new FakeDomElement()
    const percentInput = new FakeDomElement()
    const percentNumber = new FakeDomElement()
    const resultText = new FakeDomElement()
    const row16 = new FakeDomElement()
    row16.dataset.rowId = 'ios-16'
    const row17 = new FakeDomElement()
    row17.dataset.rowId = 'ios-17'

    const root = new FakeDomElement()
    root.dataset.rows = JSON.stringify(rowsData)
    root.dataset.defaultTarget = '95'
    root.dataset.targetNoun = 'iOS version'
    root.querySelector = (selector: string) => {
      if (selector === 'select[name="minimumVersion"]') return versionSelect
      if (selector === 'input[name="targetCoverage"]') return percentInput
      if (selector === 'input[name="targetCoverageNumber"]') return percentNumber
      if (selector === '[id$="-result-text"]') return resultText
      return null
    }
    root.querySelectorAll = (selector: string) => {
      if (selector === '[data-row-id]') return [row16, row17]
      return []
    }

    const fakeDocument = {
      querySelectorAll: (selector: string) => (selector === '[data-rows]' ? [root] : []),
    }

    new Function('document', 'formatPercent', js)(fakeDocument, formatPercent)

    expect(percentNumber.value).toBe('95')
    expect(row16.getAttribute('aria-pressed')).toBe('true')
    expect(row16.classList.contains('bg-white/5')).toBe(true)

    // Typing "9" (below minTarget 50) must NOT overwrite input value
    percentNumber.value = '9'
    await percentNumber.dispatch('input')
    expect(percentNumber.value).toBe('9')
    expect(percentInput.value).toBe('95')

    // Clearing input while typing must NOT overwrite input value
    percentNumber.value = ''
    await percentNumber.dispatch('input')
    expect(percentNumber.value).toBe('')

    // Trailing decimal while typing must NOT overwrite input value
    percentNumber.value = '92.'
    await percentNumber.dispatch('input')
    expect(percentNumber.value).toBe('92.')

    // Valid in-range input syncs slider and selection without clobbering input string
    percentNumber.value = '92.0'
    await percentNumber.dispatch('input')
    expect(percentNumber.value).toBe('92.0')
    expect(percentInput.value).toBe('92')
    expect(row17.getAttribute('aria-pressed')).toBe('true')

    // Out-of-range high value (> 99.9) stays untouched on input, clamps on blur
    percentNumber.value = '105'
    await percentNumber.dispatch('input')
    expect(percentNumber.value).toBe('105')

    await percentNumber.dispatch('blur')
    expect(percentNumber.value).toBe('99.9')
    expect(percentInput.value).toBe('99.9')
    // Unreachable target (99.9% > max row 97.5%) must clear previously selected row highlight and aria-pressed
    expect(row16.getAttribute('aria-pressed')).toBe('false')
    expect(row16.classList.contains('bg-white/5')).toBe(false)
    expect(row17.getAttribute('aria-pressed')).toBe('false')
    expect(row17.classList.contains('bg-white/5')).toBe(false)
    expect(resultText.textContent).toContain('Lower the coverage target.')

    // Empty value committed via change resets to default target fallback (95)
    percentNumber.value = ''
    await percentNumber.dispatch('change')
    expect(percentNumber.value).toBe('95')
    expect(row16.getAttribute('aria-pressed')).toBe('true')

    // Focusing and blurring the coverage number field without editing preserves a manual version selection
    versionSelect.value = 'ios-17'
    await versionSelect.dispatch('change')
    expect(row17.getAttribute('aria-pressed')).toBe('true')
    await percentNumber.dispatch('blur')
    expect(row17.getAttribute('aria-pressed')).toBe('true')
    expect(versionSelect.value).toBe('ios-17')
  })
})

describe('semver_tester neutral reset and advanced-toggle aria-expanded', () => {
  it('resets results to neutral placeholder when either version is cleared and syncs aria-expanded', async () => {
    const scriptSource = extractLastScript('src/pages/semver_tester.astro').replace(/^\s*import\s+.*$/gm, '')
    const js = transpiler.transformSync(scriptSource)

    const version1 = new FakeDomElement()
    const version2 = new FakeDomElement()
    const version1Status = new FakeDomElement()
    const version2Status = new FakeDomElement()
    const results = new FakeDomElement()
    const updateStrategy = new FakeDomElement()
    updateStrategy.value = 'major'
    const strategyHelp = new FakeDomElement()
    const metadataContainer = new FakeDomElement(['hidden'])
    const metadataValue = new FakeDomElement()
    const platformSelect = new FakeDomElement()
    platformSelect.value = 'ios'
    const isDevBuild = new FakeDomElement()
    const isEmulator = new FakeDomElement()
    const advancedToggle = new FakeDomElement()
    advancedToggle.setAttribute('aria-expanded', 'false')
    const advancedPanel = new FakeDomElement(['hidden'])
    const advancedChevron = new FakeDomElement()

    const switchIds = ['ios-toggle', 'android-toggle', 'dev-build-toggle', 'emulator-toggle', 'disable-downgrade-toggle']
    const switches = new Map<string, FakeDomElement>()
    for (const id of switchIds) {
      const btn = new FakeDomElement()
      btn.setAttribute('aria-checked', 'true')
      switches.set(id, btn)
    }

    const byId = new Map<string, FakeDomElement>([
      ['version1', version1],
      ['version2', version2],
      ['version1-status', version1Status],
      ['version2-status', version2Status],
      ['results', results],
      ['update-strategy', updateStrategy],
      ['strategy-help', strategyHelp],
      ['metadata-input-container', metadataContainer],
      ['metadata-value', metadataValue],
      ['platform-select', platformSelect],
      ['is-dev-build', isDevBuild],
      ['is-emulator', isEmulator],
      ['advanced-toggle', advancedToggle],
      ['advanced-panel', advancedPanel],
      ['advanced-chevron', advancedChevron],
      ...switches.entries(),
    ])

    const docListeners = new Map<string, Listener[]>()
    const fakeDocument = {
      getElementById: (id: string) => byId.get(id) ?? null,
      addEventListener: (type: string, fn: Listener) => {
        const list = docListeners.get(type) ?? []
        list.push(fn)
        docListeners.set(type, list)
      },
    }

    new Function('document', 'parse', 'canParse', 'compare', js)(fakeDocument, parse, canParse, compare)
    for (const fn of docListeners.get('DOMContentLoaded') ?? []) await fn()

    // Enter two versions -> produces verdict
    version1.value = '1.0.0'
    version2.value = '1.1.0'
    await version2.dispatch('input')
    expect(results.innerHTML).toContain('1.0.0 is older than 1.1.0')

    // Clear version2 -> must reset results to neutral placeholder (no stale verdict)
    version2.value = ''
    await version2.dispatch('input')
    expect(results.innerHTML).toContain('Enter two semantic versions to see comparison')
    expect(results.innerHTML).not.toContain('1.0.0 is older than 1.1.0')

    // Advanced toggle updates aria-expanded
    await advancedToggle.dispatch('click')
    expect(advancedPanel.classList.contains('hidden')).toBe(false)
    expect(advancedToggle.getAttribute('aria-expanded')).toBe('true')

    await advancedToggle.dispatch('click')
    expect(advancedPanel.classList.contains('hidden')).toBe(true)
    expect(advancedToggle.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('data.astro and builder-data.astro skeleton and unavailable liveness guards', () => {
  it('hides dailySkeleton unconditionally in renderTrend and cleans up unavailable state on builder-data.astro', () => {
    const source = readFileSync(resolve(webRoot, 'src/pages/builder-data.astro'), 'utf8')
    expect(source).toContain('data-daily-empty')

    const renderTrendStart = source.indexOf('function renderTrend(')
    const renderTrendEnd = source.indexOf('function renderUnavailable()')
    const renderTrendBlock = source.slice(renderTrendStart, renderTrendEnd)
    expect(renderTrendBlock).toContain('if (dailySkeleton) dailySkeleton.hidden = true')
    expect(renderTrendBlock).not.toContain('if (dailySkeleton) dailySkeleton.hidden = rows.length > 0')

    const unavailableBlock = source.slice(renderTrendEnd, source.indexOf('async function fetchMetrics()'))
    expect(unavailableBlock).toContain('trendRows = []')
    expect(unavailableBlock).toContain('if (dailySkeleton) dailySkeleton.hidden = true')
    expect(unavailableBlock).toContain('if (trendOverlay) trendOverlay.hidden = true')
    expect(unavailableBlock).toContain('if (dailyEmpty)')
    expect(unavailableBlock).toContain("if (iosProcess) iosProcess.textContent = 'Unavailable'")
    expect(unavailableBlock).toContain("if (androidProcess) androidProcess.textContent = 'Unavailable'")
    expect(unavailableBlock).toContain("if (iosTopFailure) iosTopFailure.textContent = 'Unavailable'")
    expect(unavailableBlock).toContain("if (androidTopFailure) androidTopFailure.textContent = 'Unavailable'")
  })

  it('hides dailySkeleton unconditionally in renderTrend and cleans up unavailable state on data.astro', () => {
    const source = readFileSync(resolve(webRoot, 'src/pages/data.astro'), 'utf8')
    const renderTrendStart = source.indexOf('function renderTrend(')
    const renderTrendEnd = source.indexOf('function renderUnavailable()')
    const renderTrendBlock = source.slice(renderTrendStart, renderTrendEnd)
    expect(renderTrendBlock).toContain('if (dailySkeleton) dailySkeleton.hidden = true')
    expect(renderTrendBlock).not.toContain('if (dailySkeleton) dailySkeleton.hidden = rows.length > 0')

    const unavailableBlock = source.slice(renderTrendEnd, source.indexOf('const METRICS_CACHE_KEY'))
    expect(unavailableBlock).toContain('trendRows = []')
    expect(unavailableBlock).toContain('if (dailySkeleton) dailySkeleton.hidden = true')
    expect(unavailableBlock).toContain('if (trendOverlay) trendOverlay.hidden = true')
    expect(unavailableBlock).toContain('if (dailyEmpty)')
    expect(unavailableBlock).toContain("if (iosTopFailure) iosTopFailure.textContent = 'Unavailable'")
    expect(unavailableBlock).toContain("if (androidTopFailure) androidTopFailure.textContent = 'Unavailable'")
  })
})

function createCopyButtonHarness(button: FakeDomElement) {
  let clearedTimers = 0
  let scheduledCb: (() => void) | undefined
  let nextTimerId = 1
  let shouldFail = false

  const fakeWindow = {
    setTimeout: (cb: () => void) => {
      scheduledCb = cb
      return nextTimerId++
    },
    clearTimeout: () => {
      clearedTimers += 1
    },
  }
  const fakeDocument = {
    querySelectorAll: () => [button],
  }
  const fakeCopy = async () => {
    if (shouldFail) throw new Error('blocked')
  }

  return {
    fakeWindow,
    fakeDocument,
    fakeCopy,
    getClearedTimers: () => clearedTimers,
    runScheduledTimeout: () => scheduledCb?.(),
    setShouldFail: (value: boolean) => {
      shouldFail = value
    },
  }
}

describe('web clipboard copy buttons preserve original labels, cancel timers, and report failures', () => {
  it('solutions/[builder]-to-mobile.astro keeps original label on rapid double click and shows Copy failed on error', async () => {
    const scriptSource = extractLastScript('src/pages/solutions/[builder]-to-mobile.astro').replace(/^\s*import\s+.*$/gm, '')
    const js = transpiler.transformSync(scriptSource)

    const button = new FakeDomElement()
    button.dataset.copyPrompt = 'Install Capgo'
    button.textContent = 'Copy prompt'

    const harness = createCopyButtonHarness(button)
    new Function('document', 'window', 'copyTextToClipboard', js)(harness.fakeDocument, harness.fakeWindow, harness.fakeCopy)

    // First click succeeds
    await button.dispatch('click')
    expect(button.textContent).toBe('Copied')

    // Rapid second click while still showing "Copied" must cancel timer and NOT corrupt originalLabel
    await button.dispatch('click')
    expect(harness.getClearedTimers()).toBe(1)
    expect(button.textContent).toBe('Copied')

    harness.runScheduledTimeout()
    expect(button.textContent).toBe('Copy prompt')

    // Failed copy shows explicit error feedback and restores original label
    harness.setShouldFail(true)
    await button.dispatch('click')
    expect(button.textContent).toBe('Copy failed')
    harness.runScheduledTimeout()
    expect(button.textContent).toBe('Copy prompt')
  })

  it('skills.astro keeps original label on rapid double click and shows Copy failed on error', async () => {
    const scriptSource = extractLastScript('src/pages/skills.astro').replace(/^\s*import\s+.*$/gm, '')
    const js = transpiler.transformSync(scriptSource)

    const label = new FakeDomElement()
    label.textContent = 'Copy skill'
    const button = new FakeDomElement()
    button.setAttribute('data-skills-copy', 'npx skills add capgo')
    button.querySelector = (selector: string) => (selector === '[data-skills-copy-label]' ? label : null)

    const harness = createCopyButtonHarness(button)
    new Function('document', 'window', 'copyTextToClipboard', js)(harness.fakeDocument, harness.fakeWindow, harness.fakeCopy)

    await button.dispatch('click')
    expect(label.textContent).toBe('Copied')

    await button.dispatch('click')
    expect(harness.getClearedTimers()).toBe(1)
    harness.runScheduledTimeout()
    expect(label.textContent).toBe('Copy skill')

    harness.setShouldFail(true)
    await button.dispatch('click')
    expect(label.textContent).toBe('Copy failed')
    harness.runScheduledTimeout()
    expect(label.textContent).toBe('Copy skill')
  })

  it('for-agents.astro, native-build.astro, and ios-udid-finder use shared clipboard fallback, clear timers, and report failures', () => {
    const pages = ['src/pages/for-agents.astro', 'src/pages/native-build.astro', 'src/pages/tools/ios-udid-finder/index.astro']
    for (const relPath of pages) {
      const source = readFileSync(resolve(webRoot, relPath), 'utf8')
      expect(source).toContain('copyTextToClipboard')
      expect(source).toContain('clearTimeout')
      expect(source).toContain('Copy failed')
    }
  })

  it('plugins/[slug].astro, agents/[slug].astro, and brand.astro guard rapid copy races and preserve localized labels', async () => {
    // 1. plugins/[slug].astro
    const pluginScript = extractLastScript('src/pages/plugins/[slug].astro').replace(/^\s*import\s+.*$/gm, '')
    const pluginJs = transpiler.transformSync(pluginScript)
    const pluginBtn = new FakeDomElement()
    pluginBtn.dataset.pluginCopy = 'bun add @capgo/capacitor-updater'
    pluginBtn.textContent = 'Copier'

    let resolveFirst!: () => void
    let callNum = 0
    const pendingCopy = () => {
      callNum += 1
      if (callNum === 1) {
        return new Promise<void>((resolve) => {
          resolveFirst = resolve
        })
      }
      return Promise.reject(new Error('denied'))
    }
    const pluginHarness = createCopyButtonHarness(pluginBtn)
    new Function('document', 'window', 'copyTextToClipboard', pluginJs)(pluginHarness.fakeDocument, pluginHarness.fakeWindow, pendingCopy)

    const firstClick = pluginBtn.dispatch('click')
    const secondClick = pluginBtn.dispatch('click')
    await secondClick
    expect(pluginBtn.textContent).toBe('Copy failed')
    // Resolving the stale first click must NOT overwrite the newer second click result
    resolveFirst()
    await firstClick
    expect(pluginBtn.textContent).toBe('Copy failed')
    pluginHarness.runScheduledTimeout()
    expect(pluginBtn.textContent).toBe('Copier')

    // 2. agents/[slug].astro
    const agentScript = extractLastScript('src/pages/agents/[slug].astro').replace(/^\s*import\s+.*$/gm, '')
    const agentJs = transpiler.transformSync(agentScript)
    const agentLabel = new FakeDomElement()
    agentLabel.textContent = 'Prompt kopieren'
    const agentBtn = new FakeDomElement()
    agentBtn.setAttribute('data-agent-copy', 'Use Capgo MCP')
    agentBtn.querySelector = (selector: string) => (selector === '[data-agent-copy-label]' ? agentLabel : null)
    const agentCopiedSpan = new FakeDomElement()
    agentCopiedSpan.textContent = 'Kopiert'
    const agentFailedSpan = new FakeDomElement()
    agentFailedSpan.textContent = 'Fehlgeschlagen'
    const agentHarness = createCopyButtonHarness(agentBtn)
    const agentDoc = {
      querySelector: (selector: string) => {
        if (selector === '[data-agent-copy-copied]') return agentCopiedSpan
        if (selector === '[data-agent-copy-failed]') return agentFailedSpan
        return null
      },
      querySelectorAll: (selector: string) => (selector === '[data-agent-copy]' ? [agentBtn] : []),
    }
    new Function('document', 'window', 'copyTextToClipboard', agentJs)(agentDoc, agentHarness.fakeWindow, agentHarness.fakeCopy)

    await agentBtn.dispatch('click')
    expect(agentLabel.textContent).toBe('Kopiert')
    await agentBtn.dispatch('click')
    expect(agentHarness.getClearedTimers()).toBe(1)
    agentHarness.runScheduledTimeout()
    expect(agentLabel.textContent).toBe('Prompt kopieren')

    agentHarness.setShouldFail(true)
    await agentBtn.dispatch('click')
    expect(agentLabel.textContent).toBe('Fehlgeschlagen')
    agentHarness.runScheduledTimeout()
    expect(agentLabel.textContent).toBe('Prompt kopieren')

    // 3. brand.astro
    const brandScript = extractLastScript('src/pages/brand.astro').replace(/^\s*import\s+.*$/gm, '')
    const brandJs = transpiler.transformSync(brandScript)
    const brandLabel = new FakeDomElement()
    brandLabel.textContent = '#002444'
    const brandBtn = new FakeDomElement()
    brandBtn.setAttribute('data-brand-copy-hex', '#002444')
    brandBtn.querySelector = (selector: string) => (selector === '[data-brand-copy-label]' ? brandLabel : null)
    const brandCopiedSpan = new FakeDomElement()
    brandCopiedSpan.textContent = 'Copied!'
    const brandFailedSpan = new FakeDomElement()
    brandFailedSpan.textContent = 'Failed!'
    const brandHarness = createCopyButtonHarness(brandBtn)
    const brandDoc = {
      querySelector: (selector: string) => {
        if (selector === '[data-brand-copy-copied]') return brandCopiedSpan
        if (selector === '[data-brand-copy-failed]') return brandFailedSpan
        return null
      },
      querySelectorAll: (selector: string) => (selector === '[data-brand-copy-hex]' ? [brandBtn] : []),
    }
    new Function('document', 'window', 'copyTextToClipboard', brandJs)(brandDoc, brandHarness.fakeWindow, brandHarness.fakeCopy)

    await brandBtn.dispatch('click')
    expect(brandLabel.textContent).toBe('Copied!')
    brandHarness.runScheduledTimeout()
    expect(brandLabel.textContent).toBe('#002444')
  })
})

describe('desktop header mega menus and SolutionsMegaMenu roving tabindex', () => {
  it('toggles open state on click, dismisses on Escape without focus-within trap, and closes on outside click', async () => {
    const headerSource = readFileSync(resolve(webRoot, 'src/components/Header.astro'), 'utf8')
    expect(headerSource).toContain('aria-haspopup="true"')
    expect(headerSource).toContain('aria-expanded="false"')
    expect(headerSource).toContain('data-desktop-mega')

    const makeMenu = () => {
      const root = new FakeDomElement()
      const trigger = new FakeDomElement()
      const innerLink = new FakeDomElement()
      root.querySelector = (selector: string) => (selector === '[data-desktop-mega-trigger]' ? trigger : null)
      ;(root as any).contains = (node: unknown) => node === root || node === trigger || node === innerLink
      return { root, trigger, innerLink }
    }

    const products = makeMenu()
    const solutions = makeMenu()
    const outsideNode = new FakeDomElement()
    const docListeners = new Map<string, Listener[]>()
    let activeElement: unknown = null

    products.trigger.focus = () => {
      products.trigger.focused = true
      activeElement = products.trigger
      void products.root.dispatch('focusin')
    }
    solutions.trigger.focus = () => {
      solutions.trigger.focused = true
      activeElement = solutions.trigger
      void solutions.root.dispatch('focusin')
    }

    const fakeDoc = {
      get activeElement() {
        return activeElement
      },
      querySelectorAll: (selector: string) => (selector === '[data-desktop-mega]' ? [products.root, solutions.root] : []),
      addEventListener: (type: string, fn: Listener) => {
        const list = docListeners.get(type) ?? []
        list.push(fn)
        docListeners.set(type, list)
      },
    }
    const dispatchDoc = async (type: string, event: Record<string, unknown> = {}) => {
      for (const fn of (docListeners.get(type) ?? []).slice()) await fn(event)
    }

    initDesktopMegaMenus(fakeDoc as unknown as Document)

    expect(products.trigger.getAttribute('aria-haspopup')).toBe('true')
    expect(products.trigger.getAttribute('aria-expanded')).toBe('false')

    // Click opens Products and closes sibling
    await products.trigger.dispatch('click')
    expect(products.root.hasAttribute('data-open')).toBe(true)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('true')

    // Opening Solutions closes Products
    await solutions.trigger.dispatch('click')
    expect(solutions.root.hasAttribute('data-open')).toBe(true)
    expect(products.root.hasAttribute('data-open')).toBe(false)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('false')

    // Outside click closes Solutions
    await dispatchDoc('pointerdown', { target: outsideNode })
    expect(solutions.root.hasAttribute('data-open')).toBe(false)
    expect(solutions.trigger.getAttribute('aria-expanded')).toBe('false')

    // Focus inside Products, then Escape must close, set data-dismissed, and return focus to trigger WITHOUT reopening
    activeElement = products.innerLink
    await products.root.dispatch('focusin')
    expect(products.trigger.getAttribute('aria-expanded')).toBe('true')

    await dispatchDoc('keydown', { key: 'Escape' })
    expect(products.root.hasAttribute('data-dismissed')).toBe(true)
    expect(products.root.hasAttribute('data-open')).toBe(false)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('false')
    expect(products.trigger.focused).toBe(true)

    // Moving pointer away while trigger still holds focus must preserve data-dismissed so :focus-within does not reopen it
    activeElement = products.trigger
    await products.root.dispatch('pointerleave', { pointerType: 'mouse' })
    expect(products.root.hasAttribute('data-dismissed')).toBe(true)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('false')

    // Re-focusing Products, then hovering Solutions must keep focused Products visible and expanded (never hiding a focused panel)
    await products.root.dispatch('focusin')
    expect(products.trigger.getAttribute('aria-expanded')).toBe('true')
    await solutions.root.dispatch('pointerenter', { pointerType: 'mouse' })
    expect(solutions.trigger.getAttribute('aria-expanded')).toBe('true')
    expect(products.root.hasAttribute('data-dismissed')).toBe(false)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('true')

    // Pointer hovering Products while keyboard focus is inside Solutions: Escape closes focused Solutions first and restores focus to its trigger
    await solutions.root.dispatch('pointerleave', { pointerType: 'mouse' })
    await products.root.dispatch('pointerenter', { pointerType: 'mouse' })
    activeElement = solutions.innerLink
    await products.root.dispatch('focusout', { relatedTarget: solutions.innerLink })
    await solutions.root.dispatch('focusin')
    expect(products.trigger.getAttribute('aria-expanded')).toBe('true')
    expect(solutions.trigger.getAttribute('aria-expanded')).toBe('true')

    solutions.trigger.focused = false
    await dispatchDoc('keydown', { key: 'Escape' })
    expect(solutions.root.hasAttribute('data-dismissed')).toBe(true)
    expect(solutions.trigger.getAttribute('aria-expanded')).toBe('false')
    expect(solutions.trigger.focused).toBe(true)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('true')

    // A second Escape closes the remaining hovered Products menu
    await dispatchDoc('keydown', { key: 'Escape' })
    expect(products.root.hasAttribute('data-dismissed')).toBe(true)
    expect(products.trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('SolutionsMegaMenu manages roving tabindex and Arrow/Home/End keyboard navigation', async () => {
    const scriptSource = extractLastScript('src/components/SolutionsMegaMenu.astro')
    const js = transpiler.transformSync(scriptSource)

    const tabs = [0, 1, 2, 3].map((i) => {
      const tab = new FakeDomElement()
      tab.setAttribute('aria-selected', String(i === 0))
      tab.setAttribute('tabindex', i === 0 ? '0' : '-1')
      return tab
    })
    const panels = [0, 1, 2, 3].map((i) => {
      const panel = new FakeDomElement(i === 0 ? ['is-active'] : [])
      panel.hidden = i !== 0
      return panel
    })
    const menu = new FakeDomElement()
    menu.querySelectorAll = (selector: string) => {
      if (selector === '[data-smega-tab]') return tabs
      if (selector === '[data-smega-panel]') return panels
      return []
    }
    const fakeDoc = {
      querySelectorAll: (selector: string) => (selector === '[data-smega-menu]' ? [menu] : []),
    }

    new Function('document', js)(fakeDoc)

    await tabs[0].dispatch('keydown', { key: 'End', preventDefault() {} })
    expect(tabs[3].focused).toBe(true)
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '-1', '-1', '0'])
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false', 'true'])
    expect(panels.map((p) => p.hidden)).toEqual([true, true, true, false])

    await tabs[3].dispatch('keydown', { key: 'Home', preventDefault() {} })
    expect(tabs[0].focused).toBe(true)
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1'])
    expect(panels[0].hidden).toBe(false)
  })
})

describe('CLI demo terminal, blog CTA, AskAiSection, and YouTubeFacade', () => {
  it('capgo-cli.astro avoids concurrent IO loops, resumes when switching tabs while paused, and hides replay under reduced motion', async () => {
    const cliSource = readFileSync(resolve(webRoot, 'src/pages/capgo-cli.astro'), 'utf8')
    expect(cliSource).toContain('role="tablist"')
    expect(cliSource).toContain('role="tab"')
    expect(cliSource).toContain('aria-selected="true"')

    const scriptSource = extractLastScript('src/pages/capgo-cli.astro')
    const js = transpiler.transformSync(scriptSource)

    // 1. Reduced motion hides #demo-replay and updates static panels on tab switch
    const runCliDemo = (reducedMotion: boolean) => {
      const body = new FakeDomElement()
      const title = new FakeDomElement()
      const tabRelease = new FakeDomElement(['active'])
      const tabUpload = new FakeDomElement()
      const tabBuild = new FakeDomElement()
      const replay = new FakeDomElement()
      const byId = new Map<string, FakeDomElement>([
        ['demo-term-body', body],
        ['demo-term-title', title],
        ['demo-tab-release', tabRelease],
        ['demo-tab-upload', tabUpload],
        ['demo-tab-build', tabBuild],
        ['demo-replay', replay],
      ])
      const timers = new Map<number, () => void>()
      let nextTimerId = 1
      let ioCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined

      const fakeDoc = {
        hidden: false,
        getElementById: (id: string) => byId.get(id) ?? null,
        addEventListener: () => {},
      }
      const fakeWindow = {
        innerHeight: 900,
        matchMedia: () => ({ matches: reducedMotion }),
      }
      class FakeIO {
        constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
          ioCallback = cb
        }
        observe() {}
      }
      const fakeSetTimeout = (cb: () => void) => {
        const id = nextTimerId++
        timers.set(id, cb)
        return id
      }
      const fakeClearTimeout = (id: number) => {
        timers.delete(id)
      }

      new Function('document', 'window', 'IntersectionObserver', 'setTimeout', 'clearTimeout', js)(fakeDoc, fakeWindow, FakeIO, fakeSetTimeout, fakeClearTimeout)
      return { body, title, tabRelease, tabUpload, tabBuild, replay, timers, fireIO: (isIntersecting: boolean) => ioCallback?.([{ isIntersecting }]) }
    }

    const reduced = runCliDemo(true)
    expect(reduced.replay.hidden).toBe(true)
    expect(reduced.body.innerHTML).toContain('bundle releaseType')
    await reduced.tabUpload.dispatch('click')
    expect(reduced.tabUpload.getAttribute('aria-selected')).toBe('true')
    expect(reduced.tabRelease.getAttribute('aria-selected')).toBe('false')
    expect(reduced.body.innerHTML).toContain('bundle upload')

    // ArrowRight / Home keyboard navigation updates active tab, roving tabindex, and focus
    await reduced.tabUpload.dispatch('keydown', { key: 'ArrowRight', preventDefault() {} })
    expect(reduced.tabBuild.getAttribute('aria-selected')).toBe('true')
    expect(reduced.tabBuild.getAttribute('tabindex')).toBe('0')
    expect(reduced.tabUpload.getAttribute('tabindex')).toBe('-1')
    expect(reduced.tabBuild.focused).toBe(true)
    expect(reduced.body.innerHTML).toContain('build')
    await reduced.tabBuild.dispatch('keydown', { key: 'Home', preventDefault() {} })
    expect(reduced.tabRelease.getAttribute('aria-selected')).toBe('true')
    expect(reduced.tabRelease.getAttribute('tabindex')).toBe('0')
    expect(reduced.tabRelease.focused).toBe(true)

    // 2. Normal motion: clicking a tab while paused resumes cleanly and prevents IO from starting a second loop
    const normal = runCliDemo(false)
    normal.fireIO(false) // paused = true before start
    await normal.tabUpload.dispatch('click')
    expect(normal.timers.size).toBe(1)

    // Subsequent IO intersection must NOT schedule a second concurrent timer because restart() set started = true
    normal.fireIO(true)
    expect(normal.timers.size).toBe(1)

    // Stepping timers produces upload output instead of staying blank
    const firstCb = [...normal.timers.values()][0]
    normal.timers.clear()
    firstCb()
    const secondCb = [...normal.timers.values()][0]
    normal.timers.clear()
    secondCb()
    expect(normal.body.innerHTML).toContain('bundle upload')
  })

  it('blog/[slug].astro cancels stale CTA navigation on second click, uses capgoThirdParty.ready, and guards non-Element targets', async () => {
    const scriptSource = extractLastScript('src/pages/blog/[slug].astro')
    const js = transpiler.transformSync(scriptSource)

    class FakeEl {
      dataset: Record<string, string> = {}
      id = ''
      href = ''
      target = ''
      closestLink: FakeEl | null = null
      closestBox: FakeEl | null = null
      getAttribute(name: string) {
        return name === 'href' ? this.href : null
      }
      closest(selector: string) {
        if (selector === 'a') return this.closestLink
        if (selector === '[data-blog-cta]') return this.closestBox
        return null
      }
    }

    const docListeners = new Map<string, Listener[]>()
    const navigated: string[] = []
    let resolveReadyA!: () => void
    let readyCall = 0

    const fakeDoc = {
      addEventListener: (type: string, fn: Listener) => {
        const list = docListeners.get(type) ?? []
        list.push(fn)
        docListeners.set(type, list)
      },
    }
    const fakeWindow = {
      location: {
        pathname: '/blog/sample-post/',
        assign: (url: string) => navigated.push(url),
      },
      posthog: {
        __loaded: false,
        capture: () => {},
      },
      capgoThirdParty: {
        ready: () => {
          readyCall += 1
          if (readyCall === 1) {
            return new Promise<void>((resolve) => {
              resolveReadyA = resolve
            })
          }
          return Promise.resolve()
        },
      },
    }

    new Function('document', 'window', 'Element', js)(fakeDoc, fakeWindow, FakeEl)
    const clickHandler = docListeners.get('click')![0]

    // Non-Element target (e.g. Text node) must not throw
    clickHandler({ target: { nodeType: 3 }, button: 0, preventDefault() {} })
    expect(navigated).toEqual([])

    const box = new FakeEl()
    box.dataset.blogCta = 'sidebar'
    box.dataset.ctaId = 'cta-1'

    const linkA = new FakeEl()
    linkA.href = 'https://capgo.app/register?a=1'
    linkA.closestLink = linkA
    linkA.closestBox = box

    const linkB = new FakeEl()
    linkB.href = 'https://capgo.app/pricing?b=2'
    linkB.closestLink = linkB
    linkB.closestBox = box

    clickHandler({ target: linkA, button: 0, preventDefault() {} })
    // A Ctrl-click (new tab) must NOT cancel the pending same-tab navigation for linkA
    clickHandler({ target: linkB, button: 0, ctrlKey: true, preventDefault() {} })
    clickHandler({ target: linkB, button: 0, preventDefault() {} })

    // Wait for B's ready() promise microtask, then resolve stale A
    await new Promise((r) => setTimeout(r, 10))
    resolveReadyA()
    await new Promise((r) => setTimeout(r, 10))

    expect(navigated).toEqual(['https://capgo.app/pricing?b=2'])

    // Verify a standalone plain click + Ctrl-click completes the original plain click navigation
    navigated.length = 0
    readyCall = 0
    clickHandler({ target: linkA, button: 0, preventDefault() {} })
    clickHandler({ target: linkA, button: 0, ctrlKey: true, preventDefault() {} })
    resolveReadyA()
    await new Promise((r) => setTimeout(r, 10))
    expect(navigated).toEqual(['https://capgo.app/register?a=1'])
  })

  it('AskAiSection falls back to defaultPrompt when cleared and maintains roving tabindex on radio buttons', async () => {
    const scriptSource = extractLastScript('src/components/AskAiSection.astro')
    const js = transpiler.transformSync(scriptSource)

    const prompt = new FakeDomElement()
    prompt.value = 'Explain Capgo live updates'
    const submit = new FakeDomElement()
    const label = new FakeDomElement()
    label.textContent = 'Ask ChatGPT'

    const chatgpt = new FakeDomElement()
    chatgpt.dataset.name = 'ChatGPT'
    chatgpt.dataset.url = 'https://chatgpt.com/?q='
    chatgpt.setAttribute('aria-checked', 'true')
    chatgpt.setAttribute('tabindex', '0')

    const claude = new FakeDomElement()
    claude.dataset.name = 'Claude'
    claude.dataset.url = 'https://claude.ai/new?q='
    claude.setAttribute('aria-checked', 'false')
    claude.setAttribute('tabindex', '-1')

    const root = new FakeDomElement()
    root.querySelector = (selector: string) => {
      if (selector === '[data-ask-ai-prompt]') return prompt
      if (selector === '[data-ask-ai-submit]') return submit
      if (selector === '[data-ask-ai-label]') return label
      return null
    }
    root.querySelectorAll = (selector: string) => (selector === '[data-ask-ai-provider]' ? [chatgpt, claude] : [])

    new Function('document', js)({
      querySelectorAll: (selector: string) => (selector === '[data-ask-ai]' ? [root] : []),
    })

    // Clearing textarea falls back to defaultPrompt instead of empty ?q=
    prompt.value = '   '
    await prompt.dispatch('input')
    expect(submit.href).toBe('https://chatgpt.com/?q=' + encodeURIComponent('Explain Capgo live updates'))

    // ArrowRight selects Claude, updates roving tabindex, and keeps non-empty fallback href
    await chatgpt.dispatch('keydown', { key: 'ArrowRight', preventDefault() {} })
    expect(claude.focused).toBe(true)
    expect(claude.getAttribute('aria-checked')).toBe('true')
    expect(claude.getAttribute('tabindex')).toBe('0')
    expect(chatgpt.getAttribute('tabindex')).toBe('-1')
    expect(submit.href).toBe('https://claude.ai/new?q=' + encodeURIComponent('Explain Capgo live updates'))
  })

  it('YouTubeFacade ignores modified/non-primary clicks and empty data-src without destroying fallback link', async () => {
    const scriptSource = extractLastScript('src/components/YouTubeFacade.astro')
    const js = transpiler.transformSync(scriptSource)

    const link = new FakeDomElement()
    const facade = new FakeDomElement()
    facade.dataset.src = 'https://www.youtube-nocookie.com/embed/abc?autoplay=1'
    facade.dataset.title = 'Demo video'
    facade.children = [link]
    facade.querySelector = (selector: string) => (selector === 'a' ? link : null)

    const emptyLink = new FakeDomElement()
    const emptyFacade = new FakeDomElement()
    emptyFacade.dataset.src = '   '
    emptyFacade.children = [emptyLink]
    emptyFacade.querySelector = (selector: string) => (selector === 'a' ? emptyLink : null)

    const fakeDoc = {
      querySelectorAll: (selector: string) => (selector === '[data-yt-facade]' ? [facade, emptyFacade] : []),
      createElement: () => new FakeDomElement(),
    }

    new Function('document', js)(fakeDoc)

    // Modified click (metaKey) and middle click (button: 1) must NOT preventDefault or replace fallback link
    let prevented = false
    await link.dispatch('click', {
      button: 0,
      metaKey: true,
      preventDefault: () => {
        prevented = true
      },
    })
    await link.dispatch('click', {
      button: 1,
      preventDefault: () => {
        prevented = true
      },
    })
    expect(prevented).toBe(false)
    expect(facade.children).toEqual([link])

    // Empty data-src must NOT preventDefault or destroy fallback link
    await emptyLink.dispatch('click', {
      button: 0,
      preventDefault: () => {
        prevented = true
      },
    })
    expect(prevented).toBe(false)
    expect(emptyFacade.children).toEqual([emptyLink])

    // Subsequent plain primary click STILL works (not broken by { once: true }) and mounts iframe
    await link.dispatch('click', {
      button: 0,
      preventDefault: () => {
        prevented = true
      },
    })
    expect(prevented).toBe(true)
    expect(facade.children).toHaveLength(1)
    expect((facade.children[0] as any).src).toBe('https://www.youtube-nocookie.com/embed/abc?autoplay=1')
    expect(facade.children[0].focused).toBe(true)
  })
})

describe('Product rules round 7: new mobile developer tools UI guards', () => {
  it('deep-link validator shows validation error on empty submit, hides stale results on error, trims lines, and uses copyTextWithButtonFeedback', () => {
    const scriptSource = extractLastScript('src/pages/tools/deep-link-validator/index.astro')
    expect(scriptSource).toContain('copyTextWithButtonFeedback')
    expect(scriptSource).toContain("t('missingDomain')")
    expect(scriptSource).toContain('liveCheckSeq')
    expect(scriptSource).toContain("liveResults?.classList.add('hidden')")
    expect(scriptSource).toContain('.map((line) => line.trim())')
    expect(scriptSource).not.toMatch(/catch\s*\{\s*\}/)
  })

  it('ios-privacy-manifest-generator splits comma-separated tracking domains when rendering XML and uses copyTextWithButtonFeedback', () => {
    const scriptSource = extractLastScript('src/pages/tools/ios-privacy-manifest-generator/index.astro')
    expect(scriptSource).toContain('copyTextWithButtonFeedback')
    expect(scriptSource).toContain('.split(/[\\n,]+/)')
    expect(scriptSource).not.toMatch(/\.split\('\\n'\)/)
    expect(scriptSource).not.toMatch(/catch\s*\{\s*\}/)
  })

  it('binary, fingerprint, p12, profile, icon, and screenshot tools guard async races, hide stale results on error, and avoid silent clipboard catches', () => {
    const fpScript = extractLastScript('src/pages/tools/android-sha256-fingerprint-extractor/index.astro')
    expect(fpScript).toContain('extractionSeq')
    expect(fpScript).toContain('copyTextWithButtonFeedback')
    expect(fpScript).toContain("fileInput.value = ''")

    const p12Script = extractLastScript('src/pages/tools/p12-certificate-converter/index.astro')
    expect(p12Script).toContain('operationSeq')
    expect(p12Script).toContain('copyTextWithButtonFeedback')
    expect(p12Script).toContain("resultBox?.classList.add('hidden')")

    const analyzerScript = extractLastScript('src/pages/tools/ipa-apk-analyzer/index.astro')
    expect(analyzerScript).toContain('analysisSeq')
    expect(analyzerScript).toContain("resultsEl?.classList.add('hidden')")
    expect(analyzerScript).toContain("fileInput.value = ''")

    const mpScript = extractLastScript('src/pages/tools/ios-provisioning-profile-inspector/index.astro')
    expect(mpScript).toContain('profileSeq')
    expect(mpScript).toContain('matchSeq')
    expect(mpScript).toContain('copyTextWithButtonFeedback')
    expect(mpScript).toContain('matchBtn.disabled = true')

    const iconScript = extractLastScript('src/pages/tools/app-icon-splash-generator/index.astro')
    expect(iconScript).toContain('imageLoadSeq')
    expect(iconScript).toContain('const activeSource = sourceImage')
    expect(iconScript).toContain("fileInput.value = ''")

    const screenshotScript = extractLastScript('src/pages/tools/app-store-screenshot-generator/index.astro')
    expect(screenshotScript).toContain('uploadSeq')
    expect(screenshotScript).toContain('const exportSlides = slides.map')
    expect(screenshotScript).toContain('downloadCurrentBtn.disabled = true')

    const permsScript = extractLastScript('src/pages/tools/mobile-permissions-generator/index.astro')
    expect(permsScript).toContain('copyTextToClipboard')

    const safeAreaScript = extractLastScript('src/pages/tools/mobile-safe-area-simulator/index.astro')
    expect(safeAreaScript).toContain('copyTextToClipboard')
  })
})

describe('ios-udid-finder result lookup and backup cookie fallback', () => {
  async function flushMicrotasks() {
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve()
    }
    await new Promise((resolve) => globalThis.setTimeout(resolve, 0))
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve()
    }
  }

  function encodeQueryPayload(payload: Record<string, string>) {
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  }

  function createUdidResultHarness(options: {
    href?: string
    initialHistoryState?: unknown
    initialSession?: Record<string, string> | null
    sessionMap?: Map<string, string>
    sessionReadable?: boolean | (() => boolean)
    sessionWritable?: boolean | ((key: string) => boolean)
    fetchImpl: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>
  }) {
    const astroSource = readFileSync(resolve(webRoot, 'src/pages/tools/ios-udid-finder/result.astro'), 'utf8')
    const scriptSource = extractLastScript('src/pages/tools/ios-udid-finder/result.astro')
    const js = transpiler.transformSync(scriptSource)

    const statusRegion = new FakeDomElement()
    const loading = new FakeDomElement()
    const ready = new FakeDomElement()
    ready.hidden = true
    const empty = new FakeDomElement()
    empty.hidden = true
    const udidValue = new FakeDomElement()
    const rowsRoot = new FakeDomElement()
    const emailDetails = new FakeDomElement()
    emailDetails.href = 'mailto:'
    const clearWarning = new FakeDomElement()
    clearWarning.hidden = true
    const clearWarningText = new FakeDomElement()
    const copyUdid = new FakeDomElement()
    const copyAll = new FakeDomElement()
    const shareDetails = new FakeDomElement()
    const clearDetails = new FakeDomElement()
    const retryClear = new FakeDomElement()

    const errorView = astroSource.includes('id="result-error"') ? new FakeDomElement() : null
    if (errorView) errorView.hidden = true
    const retryLookup = astroSource.includes('id="retry-lookup"') ? new FakeDomElement() : null
    const readyHeading = astroSource.includes('id="result-ready-heading"') ? new FakeDomElement() : null
    const emptyHeading = astroSource.includes('id="result-empty-heading"') ? new FakeDomElement() : null
    const errorHeading = astroSource.includes('id="result-error-heading"') ? new FakeDomElement() : null

    const bySelector = new Map<string, FakeDomElement>([
      ['#copy-status', statusRegion],
      ['#result-loading', loading],
      ['#result-ready', ready],
      ['#result-empty', empty],
      ['#udid-value', udidValue],
      ['#result-rows', rowsRoot],
      ['#email-details', emailDetails],
      ['#clear-warning', clearWarning],
      ['#clear-warning-text', clearWarningText],
      ['#copy-udid', copyUdid],
      ['#copy-all', copyAll],
      ['#share-details', shareDetails],
      ['#clear-details', clearDetails],
      ['#retry-clear', retryClear],
    ])
    if (errorView) bySelector.set('#result-error', errorView)
    if (retryLookup) bySelector.set('#retry-lookup', retryLookup)
    if (readyHeading) bySelector.set('#result-ready-heading', readyHeading)
    if (emptyHeading) bySelector.set('#result-empty-heading', emptyHeading)
    if (errorHeading) bySelector.set('#result-error-heading', errorHeading)

    const sessionMap = options.sessionMap ?? new Map<string, string>()
    if (options.initialSession) {
      sessionMap.set('capgo-udid-result', JSON.stringify(options.initialSession))
    }
    const isReadable = () => (typeof options.sessionReadable === 'function' ? options.sessionReadable() : (options.sessionReadable ?? true))
    const isWritable = (key: string) => (typeof options.sessionWritable === 'function' ? options.sessionWritable(key) : (options.sessionWritable ?? true))

    const timers = new Map<number, { cb: () => void; ms: number }>()
    let nextTimerId = 1
    const windowListeners = new Map<string, Listener[]>()
    const replaceStateCalls: string[] = []
    let currentHref = options.href ?? 'https://capgo.app/tools/ios-udid-finder/result/'
    let currentHistoryState: unknown = options.initialHistoryState ?? null

    const fakeDocument = {
      title: 'Your iPhone UDID',
      querySelector: (selector: string) => bySelector.get(selector) ?? null,
      createElement: () => new FakeDomElement(),
      body: { append: () => {} },
    }

    const fakeWindow = {
      location: {
        get href() {
          return currentHref
        },
        set href(value: string) {
          currentHref = value
        },
      },
      history: {
        get state() {
          return currentHistoryState
        },
        replaceState: (data: unknown, _unused: string, nextUrl?: string | URL | null) => {
          currentHistoryState = data
          if (nextUrl != null) {
            currentHref = new URL(String(nextUrl), currentHref).toString()
            replaceStateCalls.push(currentHref)
          }
        },
      },
      sessionStorage: {
        getItem: (key: string) => {
          if (!isReadable()) throw new Error('storage blocked')
          return sessionMap.get(key) ?? null
        },
        setItem: (key: string, value: string) => {
          if (!isWritable(key)) throw new Error('storage blocked')
          sessionMap.set(key, value)
        },
        removeItem: (key: string) => {
          if (!isWritable(key)) throw new Error('storage blocked')
          sessionMap.delete(key)
        },
      },
      setTimeout: (cb: () => void, ms = 0) => {
        const id = nextTimerId++
        timers.set(id, { cb, ms })
        return id
      },
      clearTimeout: (id?: number) => {
        if (id != null) timers.delete(id)
      },
      addEventListener: (type: string, fn: Listener) => {
        const list = windowListeners.get(type) ?? []
        list.push(fn)
        windowListeners.set(type, list)
      },
    }

    const fakeNavigator = {
      clipboard: { writeText: async () => {} },
    }

    new Function('document', 'window', 'fetch', 'navigator', js)(fakeDocument, fakeWindow, options.fetchImpl, fakeNavigator)

    return {
      fakeDocument,
      fakeWindow,
      statusRegion,
      loading,
      ready,
      empty,
      errorView,
      retryLookup,
      readyHeading,
      emptyHeading,
      errorHeading,
      clearDetails,
      retryClear,
      clearWarning,
      udidValue,
      rowsRoot,
      sessionMap,
      replaceStateCalls,
      timers,
      runTimerByMs: (ms: number) => {
        for (const [id, entry] of Array.from(timers.entries())) {
          if (entry.ms === ms) {
            timers.delete(id)
            entry.cb()
          }
        }
      },
      dispatchWindow: async (type: string, event: Record<string, unknown> = {}) => {
        for (const fn of (windowListeners.get(type) ?? []).slice()) {
          await fn(event)
        }
      },
    }
  }

  it('shows a distinct error state with working retry on non-ok and timeout responses without painting empty', async () => {
    let fetchCalls = 0
    let shouldSucceed = false
    const failed = createUdidResultHarness({
      fetchImpl: async () => {
        fetchCalls += 1
        if (!shouldSucceed) {
          return new Response(JSON.stringify({ error: 'upstream error' }), { status: 500 })
        }
        return new Response(
          JSON.stringify({
            payload: {
              udid: '00008110-RETRY',
              deviceName: 'QA iPhone',
              product: 'iPhone16,1',
              version: '18.2',
              serial: '',
              imei: '',
              meid: '',
            },
          }),
          { status: 200 },
        )
      },
    })

    await flushMicrotasks()

    expect(fetchCalls).toBe(1)
    expect(failed.loading.hidden).toBe(true)
    expect(failed.ready.hidden).toBe(true)
    expect(failed.empty.hidden).toBe(true)
    expect(failed.errorView).not.toBeNull()
    expect(failed.errorView!.hidden).toBe(false)
    expect(failed.retryLookup).not.toBeNull()
    expect(failed.statusRegion.textContent).not.toBe('No device details found. Start again in Safari.')
    expect(failed.fakeDocument.title).not.toBe('No device details yet | iOS UDID Finder')

    // Retrying after recovery displays the device and stores it in sessionStorage
    shouldSucceed = true
    await failed.retryLookup!.dispatch('click')
    await flushMicrotasks()

    expect(fetchCalls).toBe(2)
    expect(failed.errorView!.hidden).toBe(true)
    expect(failed.empty.hidden).toBe(true)
    expect(failed.ready.hidden).toBe(false)
    expect(failed.udidValue.textContent).toBe('00008110-RETRY')
    expect(JSON.parse(failed.sessionMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-RETRY')

    // 4000ms AbortController timeout also shows failed-lookup state instead of empty state
    const timedOut = createUdidResultHarness({
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    })

    await flushMicrotasks()
    expect([...timedOut.timers.values()].some((entry) => entry.ms === 4000)).toBe(true)
    timedOut.runTimerByMs(4000)
    await flushMicrotasks()

    expect(timedOut.loading.hidden).toBe(true)
    expect(timedOut.empty.hidden).toBe(true)
    expect(timedOut.ready.hidden).toBe(true)
    expect(timedOut.errorView).not.toBeNull()
    expect(timedOut.errorView!.hidden).toBe(false)
  })

  it('keeps the existing empty state on successful ok:true with payload:null and no session', async () => {
    const emptyRun = createUdidResultHarness({
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })

    await flushMicrotasks()

    expect(emptyRun.loading.hidden).toBe(true)
    expect(emptyRun.ready.hidden).toBe(true)
    expect(emptyRun.empty.hidden).toBe(false)
    if (emptyRun.errorView) expect(emptyRun.errorView.hidden).toBe(true)
    expect(emptyRun.statusRegion.textContent).toBe('No device details found. Start again in Safari.')
    expect(emptyRun.fakeDocument.title).toBe('No device details yet | iOS UDID Finder')
  })

  it('uses the backup cookie payload when ?p is present but corrupt instead of discarding it unread', async () => {
    let fetchCalls = 0
    const badQuery = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=not-valid-base64!!!',
      fetchImpl: async () => {
        fetchCalls += 1
        return new Response(
          JSON.stringify({
            payload: {
              udid: '00008110-BACKUP',
              deviceName: 'Backup iPhone',
              product: 'iPhone15,2',
              version: '18.1',
              serial: '',
              imei: '',
              meid: '',
            },
          }),
          { status: 200 },
        )
      },
    })

    await flushMicrotasks()

    expect(fetchCalls).toBe(1)
    expect(badQuery.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(badQuery.ready.hidden).toBe(false)
    expect(badQuery.empty.hidden).toBe(true)
    if (badQuery.errorView) expect(badQuery.errorView.hidden).toBe(true)
    expect(badQuery.udidValue.textContent).toBe('00008110-BACKUP')
    expect(JSON.parse(badQuery.sessionMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-BACKUP')
  })

  it('uses valid ?p immediately and still calls the result endpoint to clear the backup cookie', async () => {
    let fetchCalls = 0
    let resolveCleanup!: (res: Response) => void
    const validParam = encodeQueryPayload({
      udid: '00008110-QUERY',
      deviceName: 'Query iPhone',
      product: 'iPhone16,2',
      version: '18.2',
      serial: '',
      imei: '',
      meid: '',
    })

    const validQuery = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${validParam}`,
      fetchImpl: () => {
        fetchCalls += 1
        return new Promise((resolve) => {
          resolveCleanup = resolve
        })
      },
    })

    await flushMicrotasks()

    expect(fetchCalls).toBe(1)
    expect(validQuery.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(validQuery.ready.hidden).toBe(false)
    expect(validQuery.empty.hidden).toBe(true)
    if (validQuery.errorView) expect(validQuery.errorView.hidden).toBe(true)
    expect(validQuery.udidValue.textContent).toBe('00008110-QUERY')
    expect(JSON.parse(validQuery.sessionMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-QUERY')

    resolveCleanup(new Response(JSON.stringify({ error: 'temporary' }), { status: 500 }))
    await flushMicrotasks()

    expect(validQuery.ready.hidden).toBe(false)
    expect(validQuery.empty.hidden).toBe(true)
    if (validQuery.errorView) expect(validQuery.errorView.hidden).toBe(true)
    expect(validQuery.udidValue.textContent).toBe('00008110-QUERY')
  })

  it('does not wipe a readable session on failed endpoint reads, and only clears stale session once a fresh attempt confirms empty', async () => {
    // 1. Bad ?p + failing endpoint: show error state, keep readable session intact, do not show empty or stale device
    let retryEmpty = false
    const badQueryFailed = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      initialSession: { udid: '00008110-OLDER', deviceName: 'Older iPhone' },
      fetchImpl: async () => {
        if (!retryEmpty) return new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 })
        return new Response(JSON.stringify({ payload: null }), { status: 200 })
      },
    })

    await flushMicrotasks()

    expect(badQueryFailed.ready.hidden).toBe(true)
    expect(badQueryFailed.empty.hidden).toBe(true)
    expect(badQueryFailed.errorView).not.toBeNull()
    expect(badQueryFailed.errorView!.hidden).toBe(false)
    expect(JSON.parse(badQueryFailed.sessionMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLDER')

    // Retrying when endpoint confirms empty (ok:true, payload:null) now clears the stale session and shows empty
    retryEmpty = true
    await badQueryFailed.retryLookup!.dispatch('click')
    await flushMicrotasks()

    expect(badQueryFailed.errorView!.hidden).toBe(true)
    expect(badQueryFailed.ready.hidden).toBe(true)
    expect(badQueryFailed.empty.hidden).toBe(false)
    expect(badQueryFailed.sessionMap.has('capgo-udid-result')).toBe(false)

    // 2. No ?p + failing endpoint with an existing readable session keeps and displays the saved session
    const savedSessionFallback = createUdidResultHarness({
      initialSession: { udid: '00008110-SAVED', deviceName: 'Saved iPhone' },
      fetchImpl: async () => new Response(JSON.stringify({ error: 'unavailable' }), { status: 500 }),
    })

    await flushMicrotasks()

    expect(savedSessionFallback.ready.hidden).toBe(false)
    expect(savedSessionFallback.empty.hidden).toBe(true)
    if (savedSessionFallback.errorView) expect(savedSessionFallback.errorView.hidden).toBe(true)
    expect(savedSessionFallback.udidValue.textContent).toBe('00008110-SAVED')
    expect(JSON.parse(savedSessionFallback.sessionMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-SAVED')
  })

  it('persists pending fresh-attempt state across reloads with writable or read-only storage without showing an older device', async () => {
    // 1. Writable sessionStorage: corrupt ?p + 500 keeps OLD stored, persists pending marker, and strips ?p
    const sharedStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const firstLoad = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: sharedStorage,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'temporary' }), { status: 500 }),
    })

    await flushMicrotasks()

    expect(firstLoad.errorView!.hidden).toBe(false)
    expect(firstLoad.ready.hidden).toBe(true)
    expect(firstLoad.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(sharedStorage.get('capgo-udid-pending-attempt')).toBe('1')
    expect(JSON.parse(sharedStorage.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLD')

    // Reloading while endpoint still fails must remain in error state and never expose OLD
    const reloadFails = createUdidResultHarness({
      href: firstLoad.fakeWindow.location.href,
      sessionMap: sharedStorage,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'still down' }), { status: 502 }),
    })
    await flushMicrotasks()
    expect(reloadFails.errorView!.hidden).toBe(false)
    expect(reloadFails.ready.hidden).toBe(true)
    expect(reloadFails.empty.hidden).toBe(true)

    // Reloading when endpoint confirms empty clears both the pending marker and OLD, showing empty state
    const reloadEmpty = createUdidResultHarness({
      href: firstLoad.fakeWindow.location.href,
      sessionMap: sharedStorage,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadEmpty.empty.hidden).toBe(false)
    expect(reloadEmpty.ready.hidden).toBe(true)
    expect(sharedStorage.has('capgo-udid-pending-attempt')).toBe(false)
    expect(sharedStorage.has('capgo-udid-result')).toBe(false)

    // Reloading when endpoint returns the new device saves NEW and clears pending marker
    sharedStorage.set('capgo-udid-result', JSON.stringify({ udid: '00008110-OLD' }))
    sharedStorage.set('capgo-udid-pending-attempt', '1')
    const reloadRecovers = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: sharedStorage,
      fetchImpl: async () => new Response(JSON.stringify({ payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadRecovers.ready.hidden).toBe(false)
    expect(reloadRecovers.udidValue.textContent).toBe('00008110-NEW')
    expect(sharedStorage.has('capgo-udid-pending-attempt')).toBe(false)
    expect(JSON.parse(sharedStorage.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // 2. Refused storage writes: URL retains sanitized ?p= marker across reload until resolved
    const readOnlyStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD' })]])
    const readOnlyFirst = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 }),
    })
    await flushMicrotasks()
    expect(readOnlyFirst.errorView!.hidden).toBe(false)
    expect(readOnlyFirst.ready.hidden).toBe(true)
    expect(readOnlyFirst.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const readOnlyReloadFail = createUdidResultHarness({
      href: readOnlyFirst.fakeWindow.location.href,
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 }),
    })
    await flushMicrotasks()
    expect(readOnlyReloadFail.errorView!.hidden).toBe(false)
    expect(readOnlyReloadFail.ready.hidden).toBe(true)

    const readOnlyReloadRecover = createUdidResultHarness({
      href: readOnlyFirst.fakeWindow.location.href,
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: { udid: '00008110-RO-NEW', deviceName: 'RO iPhone' } }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(readOnlyReloadRecover.ready.hidden).toBe(false)
    expect(readOnlyReloadRecover.udidValue.textContent).toBe('00008110-RO-NEW')
    expect(readOnlyReloadRecover.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    // Reloading after a refused write must stay empty and never expose OLD
    const readOnlyPostRecoverReload = createUdidResultHarness({
      href: readOnlyReloadRecover.fakeWindow.location.href,
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(readOnlyPostRecoverReload.empty.hidden).toBe(false)
    expect(readOnlyPostRecoverReload.ready.hidden).toBe(true)

    // Refused write prevents bfcache pageshow from restoring OLD
    await readOnlyReloadRecover.dispatchWindow('pagehide', { persisted: true })
    await readOnlyReloadRecover.dispatchWindow('pageshow', { persisted: true })
    expect(readOnlyReloadRecover.ready.hidden).toBe(true)
    expect(readOnlyReloadRecover.empty.hidden).toBe(false)
  })

  it('preserves pending backup lookups across bfcache pagehide/pageshow and restores settled view states', async () => {
    // 1. Response settles while page is hidden in bfcache: saved without rendering hidden DOM, then shown on pageshow without re-fetching
    let resolveHiddenFetch!: (res: Response) => void
    let hiddenFetchCalls = 0
    const hiddenSettle = createUdidResultHarness({
      fetchImpl: () => {
        hiddenFetchCalls += 1
        return new Promise((resolve) => {
          resolveHiddenFetch = resolve
        })
      },
    })

    await hiddenSettle.dispatchWindow('pagehide', { persisted: true })
    resolveHiddenFetch(new Response(JSON.stringify({ payload: { udid: '00008110-BFCACHE', deviceName: 'Cached iPhone' } }), { status: 200 }))
    await flushMicrotasks()

    expect(hiddenSettle.ready.hidden).toBe(true)
    expect(hiddenSettle.udidValue.textContent).toBe('')
    expect(hiddenSettle.statusRegion.textContent).toBe('')
    expect(JSON.parse(hiddenSettle.sessionMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-BFCACHE')

    await hiddenSettle.dispatchWindow('pageshow', { persisted: true })
    expect(hiddenFetchCalls).toBe(1)
    expect(hiddenSettle.ready.hidden).toBe(false)
    expect(hiddenSettle.udidValue.textContent).toBe('00008110-BFCACHE')
    expect(hiddenSettle.statusRegion.textContent).toBe('Your UDID is ready.')
    expect(hiddenSettle.readyHeading!.focused).toBe(false)

    // Hidden error settlement does not announce while hidden, and publishes live-region status on restore without moving focus
    let resolveHiddenError!: (res: Response) => void
    const hiddenError = createUdidResultHarness({
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveHiddenError = resolve
        }),
    })
    await hiddenError.dispatchWindow('pagehide', { persisted: true })
    resolveHiddenError(new Response(JSON.stringify({ error: 'down' }), { status: 500 }))
    await flushMicrotasks()
    expect(hiddenError.errorView!.hidden).toBe(true)
    expect(hiddenError.statusRegion.textContent).toBe('')

    await hiddenError.dispatchWindow('pageshow', { persisted: true })
    expect(hiddenError.errorView!.hidden).toBe(false)
    expect(hiddenError.statusRegion.textContent).toBe('Could not read your device details. Try again.')
    expect(hiddenError.errorHeading!.focused).toBe(false)

    // Settled ready -> pagehide wipes DOM -> pageshow restores ready
    await hiddenSettle.dispatchWindow('pagehide', { persisted: true })
    expect(hiddenSettle.ready.hidden).toBe(true)
    expect(hiddenSettle.udidValue.textContent).toBe('')
    expect(hiddenSettle.loading.hidden).toBe(false)
    await hiddenSettle.dispatchWindow('pageshow', { persisted: true })
    expect(hiddenSettle.ready.hidden).toBe(false)
    expect(hiddenSettle.udidValue.textContent).toBe('00008110-BFCACHE')

    // 2. Response arrives after pageshow restores: no duplicate fetch, renders when active lookup completes
    let resolveRestoreFetch!: (res: Response) => void
    let restoreFetchCalls = 0
    const afterRestore = createUdidResultHarness({
      fetchImpl: () => {
        restoreFetchCalls += 1
        return new Promise((resolve) => {
          resolveRestoreFetch = resolve
        })
      },
    })

    await afterRestore.dispatchWindow('pagehide', { persisted: true })
    await afterRestore.dispatchWindow('pageshow', { persisted: true })
    expect(restoreFetchCalls).toBe(1)
    expect(afterRestore.loading.hidden).toBe(false)

    resolveRestoreFetch(new Response(JSON.stringify({ payload: { udid: '00008110-AFTER', deviceName: 'Restored iPhone' } }), { status: 200 }))
    await flushMicrotasks()
    expect(afterRestore.ready.hidden).toBe(false)
    expect(afterRestore.udidValue.textContent).toBe('00008110-AFTER')

    // 3. Settled empty and settled error states restore cleanly across pagehide/pageshow
    const emptyRestore = createUdidResultHarness({
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    await emptyRestore.dispatchWindow('pagehide', { persisted: true })
    expect(emptyRestore.empty.hidden).toBe(true)
    await emptyRestore.dispatchWindow('pageshow', { persisted: true })
    expect(emptyRestore.empty.hidden).toBe(false)

    const errorRestore = createUdidResultHarness({
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    await errorRestore.dispatchWindow('pagehide', { persisted: true })
    expect(errorRestore.errorView!.hidden).toBe(true)
    await errorRestore.dispatchWindow('pageshow', { persisted: true })
    expect(errorRestore.errorView!.hidden).toBe(false)
  })

  it('invalidates in-flight lookups on clearAllDetails, treats non-object JSON as error, and restores heading focus on retry', async () => {
    // 1. Non-object JSON bodies, missing payload keys, and invalid non-null payload values render error state, not empty
    for (const rawBody of ['[]', 'null', '{}', '{"payload":false}', '{"payload":{}}', '{"payload":"bad"}']) {
      const badJson = createUdidResultHarness({
        fetchImpl: async () => new Response(rawBody, { status: 200, headers: { 'Content-Type': 'application/json' } }),
      })
      await flushMicrotasks()
      expect(badJson.errorView!.hidden).toBe(false)
      expect(badJson.empty.hidden).toBe(true)
      expect(badJson.ready.hidden).toBe(true)
    }

    const nonNullBadPayloadSaved = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLDER', deviceName: 'Older iPhone' })]])
    const nonNullBadWithSaved = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: nonNullBadPayloadSaved,
      fetchImpl: async () => new Response('{"payload":false}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    })
    await flushMicrotasks()
    expect(nonNullBadWithSaved.ready.hidden).toBe(false)
    expect(nonNullBadWithSaved.empty.hidden).toBe(true)
    expect(nonNullBadWithSaved.udidValue.textContent).toBe('00008110-OLDER')
    expect(JSON.parse(nonNullBadPayloadSaved.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLDER')

    for (const rawBody of ['{}', '{"payload":false}']) {
      const missingPayloadFresh = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLDER', deviceName: 'Older iPhone' })]])
      const badEnvelopeRun = createUdidResultHarness({
        href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
        sessionMap: missingPayloadFresh,
        fetchImpl: async () => new Response(rawBody, { status: 200, headers: { 'Content-Type': 'application/json' } }),
      })
      await flushMicrotasks()
      expect(badEnvelopeRun.errorView!.hidden).toBe(false)
      expect(badEnvelopeRun.empty.hidden).toBe(true)
      expect(badEnvelopeRun.ready.hidden).toBe(true)
      expect(JSON.parse(missingPayloadFresh.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLDER')
      expect(missingPayloadFresh.get('capgo-udid-pending-attempt')).toBe('1')
    }

    // 2. Focus is NOT moved on initial load, and moves to the resulting heading on retry
    let retryPhase: 'fail' | 'ready' | 'empty' = 'fail'
    const focusRun = createUdidResultHarness({
      fetchImpl: async () => {
        if (retryPhase === 'fail') return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
        if (retryPhase === 'ready') return new Response(JSON.stringify({ payload: { udid: '00008110-FOCUS', deviceName: 'Focus iPhone' } }), { status: 200 })
        return new Response(JSON.stringify({ payload: null }), { status: 200 })
      },
    })
    await flushMicrotasks()
    expect(focusRun.errorView!.hidden).toBe(false)
    expect(focusRun.errorHeading!.focused).toBe(false)

    await focusRun.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(focusRun.errorHeading!.focused).toBe(true)

    retryPhase = 'ready'
    await focusRun.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(focusRun.ready.hidden).toBe(false)
    expect(focusRun.readyHeading!.focused).toBe(true)

    // 3. Clearing while a retry lookup is in flight prevents the stale response from reviving details
    let resolveInFlight!: (res: Response) => void
    let callCount = 0
    const raceClear = createUdidResultHarness({
      fetchImpl: () => {
        callCount += 1
        if (callCount === 1) return Promise.resolve(new Response(JSON.stringify({ error: 'fail' }), { status: 500 }))
        if (callCount === 2) {
          return new Promise((resolve) => {
            resolveInFlight = resolve
          })
        }
        return Promise.resolve(new Response(JSON.stringify({ payload: null }), { status: 200 }))
      },
    })
    await flushMicrotasks()

    await raceClear.retryLookup!.dispatch('click')
    const clearPromise = raceClear.clearDetails.dispatch('click')
    resolveInFlight(new Response(JSON.stringify({ payload: { udid: '00008110-STALE', deviceName: 'Stale iPhone' } }), { status: 200 }))
    await clearPromise
    await flushMicrotasks()

    expect(raceClear.ready.hidden).toBe(true)
    expect(raceClear.empty.hidden).toBe(false)
    expect(raceClear.sessionMap.has('capgo-udid-result')).toBe(false)

    // Retry resulting in empty moves focus to emptyHeading (while initial load did not move focus)
    let seenFirstFail = false
    const retryToEmpty = createUdidResultHarness({
      fetchImpl: async () => {
        if (!seenFirstFail) {
          seenFirstFail = true
          return new Response(JSON.stringify({ error: 'first' }), { status: 500 })
        }
        return new Response(JSON.stringify({ payload: null }), { status: 200 })
      },
    })
    await flushMicrotasks()
    expect(retryToEmpty.errorHeading!.focused).toBe(false)
    expect(retryToEmpty.emptyHeading!.focused).toBe(false)
    await retryToEmpty.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(retryToEmpty.empty.hidden).toBe(false)
    expect(retryToEmpty.emptyHeading!.focused).toBe(true)
  })

  it('syncs restored bfcache pages with newer same-tab attempts and protects newer saved devices from stale lookups', async () => {
    const newParam = encodeQueryPayload({
      udid: '00008110-NEW',
      deviceName: 'New iPhone',
      product: 'iPhone16,2',
      version: '18.2',
      serial: '',
      imei: '',
      meid: '',
    })

    // Subcase A: Page A (?p=corrupt, 500 -> error) enters bfcache; Page B saves NEW; Back to A shows NEW instead of error
    const sharedA = new Map<string, string>()
    const pageA = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: sharedA,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(pageA.errorView!.hidden).toBe(false)
    await pageA.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: sharedA,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(JSON.parse(sharedA.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    await pageA.dispatchWindow('pageshow', { persisted: true })
    expect(pageA.errorView!.hidden).toBe(true)
    expect(pageA.ready.hidden).toBe(false)
    expect(pageA.udidValue.textContent).toBe('00008110-NEW')
    expect(pageA.statusRegion.textContent).toBe('Your UDID is ready.')
    expect(pageA.readyHeading!.focused).toBe(false)
    expect(JSON.parse(sharedA.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // Subcase B: Page A (?p=corrupt, pending) hidden -> Page B saves NEW -> A's late payload:null must NOT delete NEW
    const sharedB = new Map<string, string>()
    let resolveLateNull!: (res: Response) => void
    const pageB1 = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: sharedB,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveLateNull = resolve
        }),
    })
    await pageB1.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: sharedB,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    resolveLateNull(new Response(JSON.stringify({ payload: null }), { status: 200 }))
    await flushMicrotasks()
    expect(JSON.parse(sharedB.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    await pageB1.dispatchWindow('pageshow', { persisted: true })
    expect(pageB1.ready.hidden).toBe(false)
    expect(pageB1.empty.hidden).toBe(true)
    expect(pageB1.udidValue.textContent).toBe('00008110-NEW')

    // Subcase C: Page A (?p=corrupt, pending) hidden -> Page B saves NEW -> A's late OLD-COOKIE must NOT overwrite NEW
    const sharedC = new Map<string, string>()
    let resolveLateOld!: (res: Response) => void
    const pageC1 = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: sharedC,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveLateOld = resolve
        }),
    })
    await pageC1.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: sharedC,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    resolveLateOld(new Response(JSON.stringify({ payload: { udid: '00008110-OLD-COOKIE', deviceName: 'Old Cookie' } }), { status: 200 }))
    await flushMicrotasks()
    expect(JSON.parse(sharedC.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    await pageC1.dispatchWindow('pageshow', { persisted: true })
    expect(pageC1.ready.hidden).toBe(false)
    expect(pageC1.udidValue.textContent).toBe('00008110-NEW')

    // Subcase D: Page A (no ?p, pending) hidden -> Page B saves NEW -> pageshow before A resolves shows NEW, and late OLD-COOKIE is ignored
    const sharedD = new Map<string, string>()
    let resolveAfterPageshow!: (res: Response) => void
    const pageD1 = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: sharedD,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveAfterPageshow = resolve
        }),
    })
    await pageD1.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: sharedD,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await pageD1.dispatchWindow('pageshow', { persisted: true })
    expect(pageD1.ready.hidden).toBe(false)
    expect(pageD1.udidValue.textContent).toBe('00008110-NEW')

    resolveAfterPageshow(new Response(JSON.stringify({ payload: { udid: '00008110-OLD-COOKIE', deviceName: 'Old Cookie' } }), { status: 200 }))
    await flushMicrotasks()
    expect(pageD1.ready.hidden).toBe(false)
    expect(pageD1.udidValue.textContent).toBe('00008110-NEW')
    expect(JSON.parse(sharedD.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // Subcase E: Page E1 settles ready, enters bfcache, E2 starts ?p=corrupt and fails; Back to E1 shows error and updates live region without moving focus
    const sharedE = new Map<string, string>()
    const pageE1 = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: sharedE,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(pageE1.statusRegion.textContent).toBe('Your UDID is ready.')
    await pageE1.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: sharedE,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(sharedE.get('capgo-udid-pending-attempt')).toBe('1')

    await pageE1.dispatchWindow('pageshow', { persisted: true })
    expect(pageE1.ready.hidden).toBe(true)
    expect(pageE1.errorView!.hidden).toBe(false)
    expect(pageE1.statusRegion.textContent).toBe('Could not read your device details. Try again.')
    expect(pageE1.errorHeading!.focused).toBe(false)
  })

  it('keeps ?p= marker on confirmed empty when storage is readable but refuses removals so reload does not expose older device', async () => {
    const readOnlyStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const firstEmpty = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    expect(firstEmpty.empty.hidden).toBe(false)
    expect(firstEmpty.ready.hidden).toBe(true)
    expect(firstEmpty.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const reloadAfterEmpty = createUdidResultHarness({
      href: firstEmpty.fakeWindow.location.href,
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    expect(reloadAfterEmpty.empty.hidden).toBe(false)
    expect(reloadAfterEmpty.ready.hidden).toBe(true)
    expect(reloadAfterEmpty.udidValue.textContent).toBe('')

    // Valid ?p=NEW with OLD stuck in read-only storage replaces the query UDID with blank ?p= so reload never exposes OLD
    const validParam = encodeQueryPayload({
      udid: '00008110-RO-VALID',
      deviceName: 'Valid RO',
      product: 'iPhone16,2',
      version: '18.2',
      serial: '',
      imei: '',
      meid: '',
    })
    const readOnlyValidQuery = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${validParam}`,
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(readOnlyValidQuery.ready.hidden).toBe(false)
    expect(readOnlyValidQuery.udidValue.textContent).toBe('00008110-RO-VALID')
    expect(readOnlyValidQuery.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const reloadAfterValid = createUdidResultHarness({
      href: readOnlyValidQuery.fakeWindow.location.href,
      sessionMap: readOnlyStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadAfterValid.empty.hidden).toBe(false)
    expect(reloadAfterValid.ready.hidden).toBe(true)

    // Partial/temporary write failure: Page A keeps ?p= while read-only, Page B saves NEW when writable, pageshow strips ?p= on A
    const partialStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const partialPageA = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: partialStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(partialPageA.errorView!.hidden).toBe(false)
    expect(partialPageA.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await partialPageA.dispatchWindow('pagehide', { persisted: true })

    const newParam = encodeQueryPayload({
      udid: '00008110-RECOVERED',
      deviceName: 'Recovered iPhone',
      product: 'iPhone16,2',
      version: '18.2',
      serial: '',
      imei: '',
      meid: '',
    })
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: partialStorage,
      sessionWritable: true,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await partialPageA.dispatchWindow('pageshow', { persisted: true })
    expect(partialPageA.ready.hidden).toBe(false)
    expect(partialPageA.udidValue.textContent).toBe('00008110-RECOVERED')
    expect(partialPageA.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')

    const reloadPartialAfterSync = createUdidResultHarness({
      href: partialPageA.fakeWindow.location.href,
      sessionMap: partialStorage,
      sessionWritable: true,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadPartialAfterSync.ready.hidden).toBe(false)
    expect(reloadPartialAfterSync.udidValue.textContent).toBe('00008110-RECOVERED')
    expect(JSON.parse(partialStorage.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-RECOVERED')

    // Direct external clearing or replacement of capgo-udid-result without changing capgo-udid-session-rev is detected via fingerprint
    const resultScriptSource = extractLastScript('src/pages/tools/ios-udid-finder/result.astro')
    expect(resultScriptSource).not.toContain('rawPayload')

    // Error-state fixture: corrupt ?p=, saved OLD in read-only storage, failed lookup -> error view + ?p=
    // Deleting ONLY capgo-udid-result while cached must replace error view with empty view and remove ?p=
    const directClearStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const directClearPage = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: directClearStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(directClearPage.errorView!.hidden).toBe(false)
    expect(directClearPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await directClearPage.dispatchWindow('pagehide', { persisted: true })

    directClearStorage.delete('capgo-udid-result')
    await directClearPage.dispatchWindow('pageshow', { persisted: true })
    expect(directClearPage.errorView!.hidden).toBe(true)
    expect(directClearPage.ready.hidden).toBe(true)
    expect(directClearPage.empty.hidden).toBe(false)
    expect(directClearPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(directClearPage.statusRegion.textContent).toBe('No device details found. Start again in Safari.')

    // Same error-state fixture: replacing capgo-udid-result without changing capgo-udid-session-rev switches from error to the replacement device
    const directReplaceStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const directReplacePage = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: directReplaceStorage,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(directReplacePage.errorView!.hidden).toBe(false)
    expect(directReplacePage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await directReplacePage.dispatchWindow('pagehide', { persisted: true })

    directReplaceStorage.set('capgo-udid-result', JSON.stringify({ udid: '00008110-REPLACED', deviceName: 'Replaced iPhone' }))
    await directReplacePage.dispatchWindow('pageshow', { persisted: true })
    expect(directReplacePage.errorView!.hidden).toBe(true)
    expect(directReplacePage.ready.hidden).toBe(false)
    expect(directReplacePage.udidValue.textContent).toBe('00008110-REPLACED')
    expect(directReplacePage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(directReplacePage.statusRegion.textContent).toBe('Your UDID is ready.')
  })

  it('does not trust pre-existing storage if blocked storage unlocks or fails dynamically across bfcache navigation', async () => {
    const newParam = encodeQueryPayload({
      udid: '00008110-NEW',
      deviceName: 'New iPhone',
      product: 'iPhone16,2',
      version: '18.2',
      serial: '',
      imei: '',
      meid: '',
    })

    // 1. Blocked storage (unreadable + non-writable) during valid ?p=NEW unlocks before pageshow -> empty, never OLD
    let readable1 = false
    let writable1 = false
    const blockedValidStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const blockedValid = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: blockedValidStorage,
      sessionReadable: () => readable1,
      sessionWritable: () => writable1,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(blockedValid.ready.hidden).toBe(false)
    expect(blockedValid.udidValue.textContent).toBe('00008110-NEW')
    expect(blockedValid.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await blockedValid.dispatchWindow('pagehide', { persisted: true })
    readable1 = true
    writable1 = true
    await blockedValid.dispatchWindow('pageshow', { persisted: true })
    expect(blockedValid.ready.hidden).toBe(true)
    expect(blockedValid.empty.hidden).toBe(false)
    expect(blockedValid.statusRegion.textContent).toBe('No device details found. Start again in Safari.')

    const reloadBlockedValid = createUdidResultHarness({
      href: blockedValid.fakeWindow.location.href,
      sessionMap: blockedValidStorage,
      sessionReadable: true,
      sessionWritable: true,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadBlockedValid.ready.hidden).toBe(true)
    expect(reloadBlockedValid.empty.hidden).toBe(false)
    expect(blockedValidStorage.has('capgo-udid-result')).toBe(false)

    // 2. Blocked storage during ?p=corrupt + empty unlocks before pageshow -> empty, keeps ?p=, and reload clears OLD
    let readable2 = false
    let writable2 = false
    const blockedEmptyStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const blockedEmpty = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: blockedEmptyStorage,
      sessionReadable: () => readable2,
      sessionWritable: () => writable2,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(blockedEmpty.empty.hidden).toBe(false)
    expect(blockedEmpty.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await blockedEmpty.dispatchWindow('pagehide', { persisted: true })
    readable2 = true
    writable2 = true
    await blockedEmpty.dispatchWindow('pageshow', { persisted: true })
    expect(blockedEmpty.ready.hidden).toBe(true)
    expect(blockedEmpty.empty.hidden).toBe(false)

    const reloadBlockedEmpty = createUdidResultHarness({
      href: blockedEmpty.fakeWindow.location.href,
      sessionMap: blockedEmptyStorage,
      sessionReadable: true,
      sessionWritable: true,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadBlockedEmpty.ready.hidden).toBe(true)
    expect(reloadBlockedEmpty.empty.hidden).toBe(false)
    expect(blockedEmptyStorage.has('capgo-udid-result')).toBe(false)

    // 2b. Blocked storage with pre-existing OLD: ?p=corrupt -> 500 -> retry returning NEW while still blocked keeps ?p= so reload after unlock does not show OLD
    let readable2b = false
    let writable2b = false
    let fail2b = true
    const blockedRetryStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const blockedRetry = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: blockedRetryStorage,
      sessionReadable: () => readable2b,
      sessionWritable: () => writable2b,
      fetchImpl: async () => {
        if (fail2b) return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
        return new Response(JSON.stringify({ payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } }), { status: 200 })
      },
    })
    await flushMicrotasks()
    expect(blockedRetry.errorView!.hidden).toBe(false)
    expect(blockedRetry.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    fail2b = false
    await blockedRetry.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(blockedRetry.ready.hidden).toBe(false)
    expect(blockedRetry.udidValue.textContent).toBe('00008110-NEW')
    expect(blockedRetry.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    readable2b = true
    writable2b = true
    const reloadAfterBlockedRetry = createUdidResultHarness({
      href: blockedRetry.fakeWindow.location.href,
      sessionMap: blockedRetryStorage,
      sessionReadable: true,
      sessionWritable: true,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadAfterBlockedRetry.ready.hidden).toBe(true)
    expect(reloadAfterBlockedRetry.empty.hidden).toBe(false)
    expect(blockedRetryStorage.has('capgo-udid-result')).toBe(false)

    // 2c. Blocked storage with pre-existing OLD: failed clearAllDetails preserves ?p= for reload, and retryClear after unlock restores trust & clears cleanly
    let readable2c = true
    let writable2c = true
    const clearBlockedStorage = new Map<string, string>()
    const clearBlockedPage = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: clearBlockedStorage,
      sessionReadable: () => readable2c,
      sessionWritable: () => writable2c,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(clearBlockedPage.ready.hidden).toBe(false)
    clearBlockedStorage.set('capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' }))

    readable2c = false
    writable2c = false
    await clearBlockedPage.clearDetails.dispatch('click')
    await flushMicrotasks()
    expect(clearBlockedPage.empty.hidden).toBe(false)
    expect(clearBlockedPage.clearWarning.hidden).toBe(false)
    expect(clearBlockedPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    readable2c = true
    const reloadAfterBlockedClear = createUdidResultHarness({
      href: clearBlockedPage.fakeWindow.location.href,
      sessionMap: clearBlockedStorage,
      sessionReadable: true,
      sessionWritable: () => writable2c,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadAfterBlockedClear.ready.hidden).toBe(true)
    expect(reloadAfterBlockedClear.empty.hidden).toBe(false)

    writable2c = true
    await clearBlockedPage.retryClear.dispatch('click')
    await flushMicrotasks()
    expect(clearBlockedPage.clearWarning.hidden).toBe(true)
    expect(clearBlockedPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(clearBlockedPage.statusRegion.textContent).toBe('Device details cleared.')
    expect(clearBlockedStorage.has('capgo-udid-result')).toBe(false)

    // 3. Blocked storage during ?p=corrupt + 500 unlocks before pageshow -> keeps error + ?p=, never OLD
    let readable3 = false
    let writable3 = false
    const blockedErrStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const blockedErr = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: blockedErrStorage,
      sessionReadable: () => readable3,
      sessionWritable: () => writable3,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(blockedErr.errorView!.hidden).toBe(false)
    expect(blockedErr.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await blockedErr.dispatchWindow('pagehide', { persisted: true })
    readable3 = true
    writable3 = true
    await blockedErr.dispatchWindow('pageshow', { persisted: true })
    expect(blockedErr.errorView!.hidden).toBe(false)
    expect(blockedErr.ready.hidden).toBe(true)
    expect(blockedErr.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    // 4. Read-only OLD + ?p=corrupt + 500 -> becomes unreadable while cached -> pageshow keeps error + ?p=
    let readable4 = true
    const unreadableRestoreStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const unreadableRestore = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: unreadableRestoreStorage,
      sessionReadable: () => readable4,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(unreadableRestore.errorView!.hidden).toBe(false)
    expect(unreadableRestore.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await unreadableRestore.dispatchWindow('pagehide', { persisted: true })
    readable4 = false
    await unreadableRestore.dispatchWindow('pageshow', { persisted: true })
    expect(unreadableRestore.errorView!.hidden).toBe(false)
    expect(unreadableRestore.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    // 5. Read-only OLD + ?p=corrupt + 500 -> becomes writable -> retry succeeds with NEW -> saves NEW, strips ?p=, and bfcache restores NEW
    let writable5 = false
    let phase5Fail = true
    const recoverStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const recoverPage = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: recoverStorage,
      sessionWritable: () => writable5,
      fetchImpl: async () => {
        if (phase5Fail) return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
        return new Response(JSON.stringify({ payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } }), { status: 200 })
      },
    })
    await flushMicrotasks()
    expect(recoverPage.errorView!.hidden).toBe(false)
    expect(recoverPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    writable5 = true
    phase5Fail = false
    await recoverPage.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(recoverPage.ready.hidden).toBe(false)
    expect(recoverPage.udidValue.textContent).toBe('00008110-NEW')
    expect(recoverPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(JSON.parse(recoverStorage.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    await recoverPage.dispatchWindow('pagehide', { persisted: true })
    await recoverPage.dispatchWindow('pageshow', { persisted: true })
    expect(recoverPage.ready.hidden).toBe(false)
    expect(recoverPage.udidValue.textContent).toBe('00008110-NEW')

    // 6. No ?p, OLD saved, storage blocked at load unlocks during pending lookup -> shows & saves NEW instead of reverting to OLD
    let readable6 = false
    let writable6 = false
    let resolveUnlockDuringLookup!: (res: Response) => void
    const unlockLookupStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const unlockDuringLookup = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: unlockLookupStorage,
      sessionReadable: () => readable6,
      sessionWritable: () => writable6,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveUnlockDuringLookup = resolve
        }),
    })
    readable6 = true
    writable6 = true
    resolveUnlockDuringLookup(new Response(JSON.stringify({ payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } }), { status: 200 }))
    await flushMicrotasks()
    expect(unlockDuringLookup.ready.hidden).toBe(false)
    expect(unlockDuringLookup.udidValue.textContent).toBe('00008110-NEW')
    expect(JSON.parse(unlockLookupStorage.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // 7. No ?p, OLD saved, storage blocked at load fails 500 -> unlocks before retry -> retry shows & saves NEW
    let readable7 = false
    let writable7 = false
    let fail7 = true
    const unlockRetryStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const unlockBeforeRetry = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: unlockRetryStorage,
      sessionReadable: () => readable7,
      sessionWritable: () => writable7,
      fetchImpl: async () => {
        if (fail7) return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
        return new Response(JSON.stringify({ payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } }), { status: 200 })
      },
    })
    await flushMicrotasks()
    expect(unlockBeforeRetry.errorView!.hidden).toBe(false)
    readable7 = true
    writable7 = true
    fail7 = false
    await unlockBeforeRetry.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(unlockBeforeRetry.ready.hidden).toBe(false)
    expect(unlockBeforeRetry.udidValue.textContent).toBe('00008110-NEW')
    expect(JSON.parse(unlockRetryStorage.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // 8. Per-key write failure: capgo-udid-result refuses writes while other keys succeed; external rev bump must not make OLD trusted again
    const partialKeyStorage = new Map<string, string>([['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone' })]])
    const partialPage = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: partialKeyStorage,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(partialPage.ready.hidden).toBe(false)
    expect(partialPage.udidValue.textContent).toBe('00008110-NEW')
    expect(partialPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await partialPage.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: partialKeyStorage,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await partialPage.dispatchWindow('pageshow', { persisted: true })
    expect(partialPage.ready.hidden).toBe(true)
    expect(partialPage.empty.hidden).toBe(false)
    expect(partialPage.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const reloadAfterPartialSync = createUdidResultHarness({
      href: partialPage.fakeWindow.location.href,
      sessionMap: partialKeyStorage,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reloadAfterPartialSync.ready.hidden).toBe(true)
    expect(reloadAfterPartialSync.empty.hidden).toBe(false)

    // 9. Late Clear server-response race: if bfcache restores a newer device from another page, stale Clear response must not show warnings or overwrite status
    const lateClearStorage = new Map<string, string>()
    let resolveLateClearServer!: (res: Response) => void
    let lateClearFetchCount = 0
    const lateClearPage = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: lateClearStorage,
      fetchImpl: () => {
        lateClearFetchCount += 1
        if (lateClearFetchCount === 1) return Promise.resolve(new Response(JSON.stringify({ payload: null }), { status: 200 }))
        return new Promise((resolve) => {
          resolveLateClearServer = resolve
        })
      },
    })
    await flushMicrotasks()
    expect(lateClearPage.ready.hidden).toBe(false)

    const lateClearPromise = lateClearPage.clearDetails.dispatch('click')
    await lateClearPage.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: lateClearStorage,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await lateClearPage.dispatchWindow('pageshow', { persisted: true })
    expect(lateClearPage.ready.hidden).toBe(false)
    expect(lateClearPage.udidValue.textContent).toBe('00008110-NEW')
    expect(lateClearPage.statusRegion.textContent).toBe('Your UDID is ready.')

    resolveLateClearServer(new Response(JSON.stringify({ error: 'down' }), { status: 500 }))
    await lateClearPromise
    await flushMicrotasks()
    expect(lateClearPage.clearWarning.hidden).toBe(true)
    expect(lateClearPage.statusRegion.textContent).toBe('Your UDID is ready.')

    // 10. Clear warning stays visible on unsuperseded restore, hides when external page confirms empty, and does not announce while hidden
    const clearWarnStorage = new Map<string, string>()
    let clearWarnCall = 0
    const clearWarnPage = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: clearWarnStorage,
      fetchImpl: async () => {
        clearWarnCall += 1
        if (clearWarnCall === 1) return new Response(JSON.stringify({ payload: null }), { status: 200 })
        return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
      },
    })
    await flushMicrotasks()
    await clearWarnPage.clearDetails.dispatch('click')
    await flushMicrotasks()
    expect(clearWarnPage.empty.hidden).toBe(false)
    expect(clearWarnPage.clearWarning.hidden).toBe(false)

    // Unsuperseded Back restore preserves Clear warning
    await clearWarnPage.dispatchWindow('pagehide', { persisted: true })
    await clearWarnPage.dispatchWindow('pageshow', { persisted: true })
    expect(clearWarnPage.empty.hidden).toBe(false)
    expect(clearWarnPage.clearWarning.hidden).toBe(false)

    // Page B confirms empty lookup -> Back to A clears superseded warning while keeping empty view
    await clearWarnPage.dispatchWindow('pagehide', { persisted: true })
    createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: clearWarnStorage,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await clearWarnPage.dispatchWindow('pageshow', { persisted: true })
    expect(clearWarnPage.empty.hidden).toBe(false)
    expect(clearWarnPage.clearWarning.hidden).toBe(true)
    expect(clearWarnPage.statusRegion.textContent).toBe('No device details found. Start again in Safari.')

    // Clear finishing while hidden skips live-region announcement while hidden
    let resolveHiddenClear!: (res: Response) => void
    let hiddenClearCall = 0
    const hiddenClearPage = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      fetchImpl: () => {
        hiddenClearCall += 1
        if (hiddenClearCall === 1) return Promise.resolve(new Response(JSON.stringify({ payload: null }), { status: 200 }))
        return new Promise((resolve) => {
          resolveHiddenClear = resolve
        })
      },
    })
    await flushMicrotasks()
    expect(hiddenClearPage.statusRegion.textContent).toBe('Your UDID is ready.')
    const hiddenClearPromise = hiddenClearPage.clearDetails.dispatch('click')
    await hiddenClearPage.dispatchWindow('pagehide', { persisted: true })
    resolveHiddenClear(new Response(JSON.stringify({ error: 'down' }), { status: 500 }))
    await hiddenClearPromise
    await flushMicrotasks()
    expect(hiddenClearPage.statusRegion.textContent).toBe('Your UDID is ready.')

    // 11. Blocked reload rechecks pendingFreshAttempt after storage unlocks (both during lookup and before retry)
    const oldPayload = { udid: '00008110-OLD', deviceName: 'Old iPhone' }
    const setupPendingWithOld = () =>
      new Map<string, string>([
        ['capgo-udid-result', JSON.stringify(oldPayload)],
        ['capgo-udid-pending-attempt', '1'],
      ])

    // Subcase 11a: reload while blocked, unlocks during lookup, endpoint returns 500 -> shows error (not OLD), keeps OLD and pending marker
    let readable11a = false
    let writable11a = false
    let resolve11a!: (res: Response) => void
    const pendingUnlockFailMap = setupPendingWithOld()
    const pendingUnlockFail = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: pendingUnlockFailMap,
      sessionReadable: () => readable11a,
      sessionWritable: () => writable11a,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolve11a = resolve
        }),
    })
    readable11a = true
    writable11a = true
    resolve11a(new Response(JSON.stringify({ error: 'down' }), { status: 500 }))
    await flushMicrotasks()
    expect(pendingUnlockFail.ready.hidden).toBe(true)
    expect(pendingUnlockFail.errorView!.hidden).toBe(false)
    expect(JSON.parse(pendingUnlockFailMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLD')
    expect(pendingUnlockFailMap.get('capgo-udid-pending-attempt')).toBe('1')

    // Subcase 11b: reload while blocked, unlocks during lookup, endpoint returns payload:null -> shows empty (not OLD) and clears OLD + pending
    let readable11b = false
    let writable11b = false
    let resolve11b!: (res: Response) => void
    const pendingUnlockEmptyMap = setupPendingWithOld()
    const pendingUnlockEmpty = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: pendingUnlockEmptyMap,
      sessionReadable: () => readable11b,
      sessionWritable: () => writable11b,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolve11b = resolve
        }),
    })
    readable11b = true
    writable11b = true
    resolve11b(new Response(JSON.stringify({ payload: null }), { status: 200 }))
    await flushMicrotasks()
    expect(pendingUnlockEmpty.ready.hidden).toBe(true)
    expect(pendingUnlockEmpty.empty.hidden).toBe(false)
    expect(pendingUnlockEmptyMap.has('capgo-udid-result')).toBe(false)
    expect(pendingUnlockEmptyMap.has('capgo-udid-pending-attempt')).toBe(false)

    // Subcase 11c: reload fails 500 while blocked, unlocks before Retry, Retry returns 500 -> shows error (not OLD), keeps OLD and pending
    let readable11c = false
    let writable11c = false
    const pendingRetryUnlockMap = setupPendingWithOld()
    const pendingRetryUnlock = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: pendingRetryUnlockMap,
      sessionReadable: () => readable11c,
      sessionWritable: () => writable11c,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'still down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(pendingRetryUnlock.errorView!.hidden).toBe(false)
    readable11c = true
    writable11c = true
    await pendingRetryUnlock.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(pendingRetryUnlock.ready.hidden).toBe(true)
    expect(pendingRetryUnlock.errorView!.hidden).toBe(false)
    expect(JSON.parse(pendingRetryUnlockMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLD')
    expect(pendingRetryUnlockMap.get('capgo-udid-pending-attempt')).toBe('1')

    // 12. Unverified in-flight lookup across pagehide must not overwrite or delete Page B's committed result after storage unlocks
    for (const delayedBody of [
      { payload: { udid: '00008110-OLD', deviceName: 'Old iPhone', product: 'iPhone14,2', version: '17.0', serial: '', imei: '', meid: '' } },
      { payload: null },
    ]) {
      let readable12 = false
      let writable12 = false
      let resolveDelayedA!: (res: Response) => void
      const unverifiedMap = new Map<string, string>()
      const page12A = createUdidResultHarness({
        href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
        sessionMap: unverifiedMap,
        sessionReadable: () => readable12,
        sessionWritable: () => writable12,
        fetchImpl: () =>
          new Promise((resolve) => {
            resolveDelayedA = resolve
          }),
      })
      await page12A.dispatchWindow('pagehide', { persisted: true })

      readable12 = true
      writable12 = true
      createUdidResultHarness({
        href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
        sessionMap: unverifiedMap,
        sessionReadable: () => readable12,
        sessionWritable: () => writable12,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      expect(JSON.parse(unverifiedMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

      await page12A.dispatchWindow('pageshow', { persisted: true })
      resolveDelayedA(new Response(JSON.stringify(delayedBody), { status: 200 }))
      await flushMicrotasks()
      expect(page12A.ready.hidden).toBe(false)
      expect(page12A.udidValue.textContent).toBe('00008110-NEW')
      expect(JSON.parse(unverifiedMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')
      expect(page12A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    }

    // Codex P2: Page A starts blocked (?p=corrupt, deferred) -> pagehide -> unlocks -> Page B saves NEW then clears it -> Back to A -> A resolves OLD -> must keep empty view & empty storage
    let readableClearRace = false
    let writableClearRace = false
    let resolveClearRaceA!: (res: Response) => void
    const clearRaceMap = new Map<string, string>()
    const pageClearRaceA = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: clearRaceMap,
      sessionReadable: () => readableClearRace,
      sessionWritable: () => writableClearRace,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveClearRaceA = resolve
        }),
    })
    await pageClearRaceA.dispatchWindow('pagehide', { persisted: true })

    readableClearRace = true
    writableClearRace = true
    const pageClearRaceB = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: clearRaceMap,
      sessionReadable: () => readableClearRace,
      sessionWritable: () => writableClearRace,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    await pageClearRaceB.clearDetails.dispatch('click')
    await flushMicrotasks()
    expect(clearRaceMap.has('capgo-udid-result')).toBe(false)

    await pageClearRaceA.dispatchWindow('pageshow', { persisted: true })
    resolveClearRaceA(
      new Response(JSON.stringify({ payload: { udid: '00008110-OLD', deviceName: 'Old iPhone', product: 'iPhone14,2', version: '17.0', serial: '', imei: '', meid: '' } }), {
        status: 200,
      }),
    )
    await flushMicrotasks()
    expect(pageClearRaceA.ready.hidden).toBe(true)
    expect(pageClearRaceA.empty.hidden).toBe(false)
    expect(pageClearRaceA.udidValue.textContent).toBe('')
    expect(clearRaceMap.has('capgo-udid-result')).toBe(false)

    // Raw pre-existing OLD without Page B commit when blocked page hits pagehide + unlocks is still cleared by A's fresh confirmed empty
    let readableRawUnlock = false
    let writableRawUnlock = false
    let resolveRawUnlock!: (res: Response) => void
    const rawUnlockMap = new Map<string, string>([['capgo-udid-result', JSON.stringify(oldPayload)]])
    const pageRawUnlock = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: rawUnlockMap,
      sessionReadable: () => readableRawUnlock,
      sessionWritable: () => writableRawUnlock,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolveRawUnlock = resolve
        }),
    })
    await pageRawUnlock.dispatchWindow('pagehide', { persisted: true })
    readableRawUnlock = true
    writableRawUnlock = true
    await pageRawUnlock.dispatchWindow('pageshow', { persisted: true })
    resolveRawUnlock(new Response(JSON.stringify({ payload: null }), { status: 200 }))
    await flushMicrotasks()
    expect(rawUnlockMap.has('capgo-udid-result')).toBe(false)
    expect(pageRawUnlock.empty.hidden).toBe(false)

    // 13. Distinguishing a successful identical-JSON commit from an attempt-only revision (and untrusted pending Back transition)
    // Subcase 13a: A distrusts OLD -> writable Page B commits identical OLD JSON -> Back to A trusts OLD, strips ?p=, and reload keeps OLD
    const sameJsonParam = encodeQueryPayload({
      udid: '00008110-OLD',
      deviceName: 'Old iPhone',
      product: '',
      version: '',
      serial: '',
      imei: '',
      meid: '',
    })
    let writable13a = false
    const sameJsonStorage = new Map<string, string>([
      ['capgo-udid-result', JSON.stringify({ udid: '00008110-OLD', deviceName: 'Old iPhone', product: '', version: '', serial: '', imei: '', meid: '' })],
    ])
    const page13A = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: sameJsonStorage,
      sessionWritable: () => writable13a,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(page13A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
    await page13A.dispatchWindow('pagehide', { persisted: true })

    writable13a = true
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
      sessionMap: sameJsonStorage,
      sessionWritable: true,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await page13A.dispatchWindow('pageshow', { persisted: true })
    expect(page13A.ready.hidden).toBe(false)
    expect(page13A.udidValue.textContent).toBe('00008110-OLD')
    expect(page13A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')

    const reload13a = createUdidResultHarness({
      href: page13A.fakeWindow.location.href,
      sessionMap: sameJsonStorage,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reload13a.ready.hidden).toBe(false)
    expect(reload13a.udidValue.textContent).toBe('00008110-OLD')

    // Subcase 13b: Per-key write failure (capgo-udid-result refuses writes while other keys succeed) on unfinished fresh attempt A
    const partial13bMap = new Map<string, string>([['capgo-udid-result', JSON.stringify(oldPayload)]])
    const page13B = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: partial13bMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(page13B.errorView!.hidden).toBe(false)
    await page13B.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: partial13bMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await page13B.dispatchWindow('pageshow', { persisted: true })
    expect(page13B.ready.hidden).toBe(true)
    expect(page13B.empty.hidden).toBe(false)
    expect(page13B.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const reload13b = createUdidResultHarness({
      href: page13B.fakeWindow.location.href,
      sessionMap: partial13bMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reload13b.ready.hidden).toBe(true)
    expect(reload13b.empty.hidden).toBe(false)

    // 14. Additional guards: readable-empty strips ?p= even when unwritable; pageshow catches late pending; unlocked baseline tracks later external saves
    const roEmptyValid = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionReadable: true,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(roEmptyValid.ready.hidden).toBe(false)
    expect(roEmptyValid.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')

    let readable14b = false
    let writable14b = false
    const latePendingMap = new Map<string, string>()
    const latePendingPage = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: latePendingMap,
      sessionReadable: () => readable14b,
      sessionWritable: () => writable14b,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    await latePendingPage.dispatchWindow('pagehide', { persisted: true })
    readable14b = true
    writable14b = true
    latePendingMap.set('capgo-udid-pending-attempt', '1')
    await latePendingPage.dispatchWindow('pageshow', { persisted: true })
    expect(latePendingPage.errorView!.hidden).toBe(false)
    expect(latePendingPage.statusRegion.textContent).toBe('Could not read your device details. Try again.')

    let readable14c = false
    let writable14c = false
    let resolve14c!: (res: Response) => void
    const snapshotRefreshMap = new Map<string, string>()
    const snapshotRefreshPage = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: snapshotRefreshMap,
      sessionReadable: () => readable14c,
      sessionWritable: () => writable14c,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolve14c = resolve
        }),
    })
    readable14c = true
    writable14c = true
    resolve14c(new Response(JSON.stringify({ payload: null }), { status: 200 }))
    await flushMicrotasks()
    await snapshotRefreshPage.dispatchWindow('pagehide', { persisted: true })

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: snapshotRefreshMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await snapshotRefreshPage.dispatchWindow('pageshow', { persisted: true })
    expect(snapshotRefreshPage.ready.hidden).toBe(false)
    expect(snapshotRefreshPage.udidValue.textContent).toBe('00008110-NEW')

    // 15. Page 0 commits OLD with normal revision timestamps; Page A opens blocked -> pagehide -> storage unlocks -> Back -> lookup settles -> reload never reverts to OLD
    for (const scenario of [
      {
        href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
        responseBody: { payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } },
        expectUdid: '00008110-NEW',
      },
      { href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt', responseBody: { payload: null }, expectUdid: null },
      { href: 'https://capgo.app/tools/ios-udid-finder/result/', responseBody: { payload: { udid: '00008110-NEW', deviceName: 'New iPhone' } }, expectUdid: '00008110-NEW' },
    ]) {
      const priorRevMap = new Map<string, string>()
      createUdidResultHarness({
        href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
        sessionMap: priorRevMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      expect(JSON.parse(priorRevMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-OLD')

      let readable15 = false
      let writable15 = false
      let resolve15!: (res: Response) => void
      const page15 = createUdidResultHarness({
        href: scenario.href,
        sessionMap: priorRevMap,
        sessionReadable: () => readable15,
        sessionWritable: () => writable15,
        fetchImpl: () =>
          new Promise((resolve) => {
            resolve15 = resolve
          }),
      })
      await page15.dispatchWindow('pagehide', { persisted: true })
      readable15 = true
      writable15 = true
      await page15.dispatchWindow('pageshow', { persisted: true })
      resolve15(new Response(JSON.stringify(scenario.responseBody), { status: 200 }))
      await flushMicrotasks()

      const reload15 = createUdidResultHarness({
        href: page15.fakeWindow.location.href,
        sessionMap: priorRevMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      if (scenario.expectUdid) {
        expect(reload15.ready.hidden).toBe(false)
        expect(reload15.udidValue.textContent).toBe(scenario.expectUdid)
      } else {
        expect(reload15.ready.hidden).toBe(true)
        expect(reload15.empty.hidden).toBe(false)
        expect(priorRevMap.has('capgo-udid-result')).toBe(false)
      }
    }

    // 16. Blocked Page A fails 500 -> storage unlocks -> Page B saves NEW -> Back to A syncs to NEW so Retry cannot wipe NEW
    let readable16 = false
    let writable16 = false
    const errUnlockSyncMap = new Map<string, string>()
    const page16A = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: errUnlockSyncMap,
      sessionReadable: () => readable16,
      sessionWritable: () => writable16,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(page16A.errorView!.hidden).toBe(false)
    await page16A.dispatchWindow('pagehide', { persisted: true })

    readable16 = true
    writable16 = true
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: errUnlockSyncMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await page16A.dispatchWindow('pageshow', { persisted: true })
    expect(page16A.errorView!.hidden).toBe(true)
    expect(page16A.ready.hidden).toBe(false)
    expect(page16A.udidValue.textContent).toBe('00008110-NEW')
    expect(page16A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')

    // Partial unlock variant: Page 0 saved OLD, storage blocks during Page A (no ?p), then only non-result keys unlock and Page B bumps rev without changing commitRev
    const partialUnlockMap = new Map<string, string>()
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
      sessionMap: partialUnlockMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    let readable16b = false
    let writable16b = false
    const page16B1 = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: partialUnlockMap,
      sessionReadable: () => readable16b,
      sessionWritable: () => writable16b,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    await page16B1.dispatchWindow('pagehide', { persisted: true })

    readable16b = true
    writable16b = true
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: partialUnlockMap,
      sessionReadable: true,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    await page16B1.dispatchWindow('pageshow', { persisted: true })
    expect(page16B1.ready.hidden).toBe(true)
    expect(page16B1.empty.hidden).toBe(false)
    expect(page16B1.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    // 17. Full-page Back reload with leftover ?p= marker preserves newer committed NEW2 (and still clears un-superseded pre-marker OLD)
    const new2Param = encodeQueryPayload({
      udid: '00008110-NEW2',
      deviceName: 'New2 iPhone',
      product: 'iPhone16,2',
      version: '18.3',
      serial: '',
      imei: '',
      meid: '',
    })
    for (const startHref of ['https://capgo.app/tools/ios-udid-finder/result/?p=corrupt', `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`]) {
      const preMarkerMap = new Map<string, string>()
      createUdidResultHarness({
        href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
        sessionMap: preMarkerMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()

      // Case A: blocked load leaves ?p= + history.state -> no Page B commit -> reload with state clears OLD cleanly
      const blockedMarkerOnly = createUdidResultHarness({
        href: startHref,
        sessionMap: preMarkerMap,
        sessionReadable: false,
        sessionWritable: false,
        fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
      })
      await flushMicrotasks()
      expect(blockedMarkerOnly.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
      expect(blockedMarkerOnly.fakeWindow.history.state).not.toBeNull()

      const reloadNoNewerCommit = createUdidResultHarness({
        href: blockedMarkerOnly.fakeWindow.location.href,
        initialHistoryState: blockedMarkerOnly.fakeWindow.history.state,
        sessionMap: preMarkerMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      expect(reloadNoNewerCommit.ready.hidden).toBe(true)
      expect(reloadNoNewerCommit.empty.hidden).toBe(false)
      expect(preMarkerMap.has('capgo-udid-result')).toBe(false)

      // Case B: blocked load leaves ?p= + history.state -> storage unlocks & Page B saves NEW2 -> full-page Back reload preserves and shows NEW2
      const fullReloadMap = new Map<string, string>()
      const page17A = createUdidResultHarness({
        href: startHref,
        sessionMap: fullReloadMap,
        sessionReadable: false,
        sessionWritable: false,
        fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
      })
      await flushMicrotasks()
      expect(page17A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

      createUdidResultHarness({
        href: `https://capgo.app/tools/ios-udid-finder/result/?p=${new2Param}`,
        sessionMap: fullReloadMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      expect(JSON.parse(fullReloadMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW2')

      const fullBackLoad = createUdidResultHarness({
        href: page17A.fakeWindow.location.href,
        initialHistoryState: page17A.fakeWindow.history.state,
        sessionMap: fullReloadMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      expect(fullBackLoad.ready.hidden).toBe(false)
      expect(fullBackLoad.empty.hidden).toBe(true)
      expect(fullBackLoad.udidValue.textContent).toBe('00008110-NEW2')
      expect(fullBackLoad.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
      expect(JSON.parse(fullReloadMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW2')
    }

    // 18. Retry checks hasExternalSessionChange before resetting baseline when storage was blocked again on restore and unlocks before click
    for (const retryResponse of [
      { payload: null },
      { payload: { udid: '00008110-OLD', deviceName: 'Old iPhone', product: 'iPhone14,2', version: '17.0', serial: '', imei: '', meid: '' } },
    ]) {
      let readable18 = false
      let writable18 = false
      let fetchCalls18 = 0
      const retrySyncMap = new Map<string, string>()
      const page18A = createUdidResultHarness({
        href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
        sessionMap: retrySyncMap,
        sessionReadable: () => readable18,
        sessionWritable: () => writable18,
        fetchImpl: async () => {
          fetchCalls18 += 1
          if (fetchCalls18 === 1) return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
          return new Response(JSON.stringify(retryResponse), { status: 200 })
        },
      })
      await flushMicrotasks()
      expect(fetchCalls18).toBe(1)
      expect(page18A.errorView!.hidden).toBe(false)
      await page18A.dispatchWindow('pagehide', { persisted: true })

      readable18 = true
      writable18 = true
      createUdidResultHarness({
        href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
        sessionMap: retrySyncMap,
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()

      readable18 = false
      await page18A.dispatchWindow('pageshow', { persisted: true })
      expect(page18A.errorView!.hidden).toBe(false)

      readable18 = true
      await page18A.retryLookup!.dispatch('click')
      await flushMicrotasks()
      expect(fetchCalls18).toBe(1)
      expect(page18A.errorView!.hidden).toBe(true)
      expect(page18A.ready.hidden).toBe(false)
      expect(page18A.udidValue.textContent).toBe('00008110-NEW')
      expect(page18A.readyHeading!.focused).toBe(true)
      expect(page18A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
      expect(JSON.parse(retrySyncMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')
    }

    // 19. Atomic embedded _commitRev protects Page B's save even when both separate revision keys fail quota writes
    for (const startHref19 of ['https://capgo.app/tools/ios-udid-finder/result/?p=corrupt', 'https://capgo.app/tools/ios-udid-finder/result/']) {
      for (const delayedBody19 of [
        { payload: { udid: '00008110-OLD', deviceName: 'Old iPhone', product: 'iPhone14,2', version: '17.0', serial: '', imei: '', meid: '' } },
        { payload: null },
      ]) {
        let readable19 = false
        let writable19: boolean | ((key: string) => boolean) = false
        let resolve19A!: (res: Response) => void
        const quotaMap = new Map<string, string>()
        const page19A = createUdidResultHarness({
          href: startHref19,
          sessionMap: quotaMap,
          sessionReadable: () => readable19,
          sessionWritable: (key) => (typeof writable19 === 'function' ? writable19(key) : writable19),
          fetchImpl: () =>
            new Promise((resolve) => {
              resolve19A = resolve
            }),
        })
        await page19A.dispatchWindow('pagehide', { persisted: true })

        readable19 = true
        writable19 = (key) => key === 'capgo-udid-result'
        createUdidResultHarness({
          href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
          sessionMap: quotaMap,
          sessionReadable: () => readable19,
          sessionWritable: (key) => (typeof writable19 === 'function' ? writable19(key) : writable19),
          fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
        })
        await flushMicrotasks()
        expect(quotaMap.has('capgo-udid-session-rev')).toBe(false)
        expect(quotaMap.has('capgo-udid-session-commit')).toBe(false)
        expect(JSON.parse(quotaMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

        await page19A.dispatchWindow('pageshow', { persisted: true })
        resolve19A(new Response(JSON.stringify(delayedBody19), { status: 200 }))
        await flushMicrotasks()
        expect(page19A.ready.hidden).toBe(false)
        expect(page19A.udidValue.textContent).toBe('00008110-NEW')
        expect(page19A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
        expect(JSON.parse(quotaMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')
        expect(page19A.rowsRoot.children.length).toBeGreaterThan(0)
        expect(JSON.stringify(page19A.rowsRoot.children)).not.toContain('_commitRev')
      }
    }

    // 20. Refused Clear bumps capgo-udid-session-rev when OLD remains in storage so Back to Page A does not show OLD
    const refusedClearMap = new Map<string, string>()
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
      sessionMap: refusedClearMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    const page20A = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: refusedClearMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(page20A.ready.hidden).toBe(false)
    expect(page20A.udidValue.textContent).toBe('00008110-OLD')
    await page20A.dispatchWindow('pagehide', { persisted: true })

    const page20B = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: refusedClearMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    await page20B.clearDetails.dispatch('click')
    await flushMicrotasks()

    await page20A.dispatchWindow('pageshow', { persisted: true })
    expect(page20A.ready.hidden).toBe(true)
    expect(page20A.empty.hidden).toBe(false)
    expect(page20A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    // 21. Refused Clear keeps OLD hidden on reload when Page A saved OLD itself (both external sync and clearAllDetails on A)
    // Case A: Page A saves OLD itself -> Page B refused Clear -> Back to A -> reload A must stay empty
    const selfSaveSyncClearMap = new Map<string, string>()
    const page21A = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
      sessionMap: selfSaveSyncClearMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(page21A.ready.hidden).toBe(false)
    expect(page21A.udidValue.textContent).toBe('00008110-OLD')
    await page21A.dispatchWindow('pagehide', { persisted: true })

    const page21B = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/',
      sessionMap: selfSaveSyncClearMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    await page21B.clearDetails.dispatch('click')
    await flushMicrotasks()

    await page21A.dispatchWindow('pageshow', { persisted: true })
    expect(page21A.ready.hidden).toBe(true)
    expect(page21A.empty.hidden).toBe(false)
    expect(page21A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const reload21A = createUdidResultHarness({
      href: page21A.fakeWindow.location.href,
      initialHistoryState: page21A.fakeWindow.history.state,
      sessionMap: selfSaveSyncClearMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reload21A.ready.hidden).toBe(true)
    expect(reload21A.empty.hidden).toBe(false)

    // Case B: Page A saves OLD itself -> storage turns read-only on capgo-udid-result -> Clear on A -> reload A must stay empty
    let writable21b: boolean | ((key: string) => boolean) = true
    const selfClearDirectMap = new Map<string, string>()
    const page21Direct = createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
      sessionMap: selfClearDirectMap,
      sessionWritable: (key) => (typeof writable21b === 'function' ? writable21b(key) : writable21b),
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(page21Direct.ready.hidden).toBe(false)

    writable21b = (key) => key !== 'capgo-udid-result'
    await page21Direct.clearDetails.dispatch('click')
    await flushMicrotasks()
    expect(page21Direct.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    const reload21Direct = createUdidResultHarness({
      href: page21Direct.fakeWindow.location.href,
      initialHistoryState: page21Direct.fakeWindow.history.state,
      sessionMap: selfClearDirectMap,
      sessionWritable: (key) => key !== 'capgo-udid-result',
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(reload21Direct.ready.hidden).toBe(true)
    expect(reload21Direct.empty.hidden).toBe(false)

    // 22. Full-page Back reload while storage is blocked again preserves marker timestamp and reload lookup start ordering
    // Subcase A1: storage unlocks during reload lookup and endpoint returns empty -> keeps and shows NEW
    const blockedReloadEmptyMap = new Map<string, string>()
    const page22A = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: blockedReloadEmptyMap,
      sessionReadable: false,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(page22A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: blockedReloadEmptyMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(JSON.parse(blockedReloadEmptyMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    let readable22a1 = false
    let writable22a1 = false
    let resolve22a1!: (res: Response) => void
    const backBlockedEmpty = createUdidResultHarness({
      href: page22A.fakeWindow.location.href,
      initialHistoryState: page22A.fakeWindow.history.state,
      sessionMap: blockedReloadEmptyMap,
      sessionReadable: () => readable22a1,
      sessionWritable: () => writable22a1,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolve22a1 = resolve
        }),
    })

    readable22a1 = true
    writable22a1 = true
    resolve22a1(new Response(JSON.stringify({ payload: null }), { status: 200 }))
    await flushMicrotasks()
    expect(backBlockedEmpty.ready.hidden).toBe(false)
    expect(backBlockedEmpty.udidValue.textContent).toBe('00008110-NEW')
    expect(backBlockedEmpty.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(JSON.parse(blockedReloadEmptyMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // Subcase A2: storage unlocks during reload lookup and endpoint returns fresh backup cookie NEWEST -> saves and shows NEWEST
    const newestPayload = { udid: '00008110-NEWEST', deviceName: 'Newest iPhone', product: 'iPhone17,1', version: '18.4', serial: '', imei: '', meid: '' }
    const blockedReloadNewestMap = new Map<string, string>()
    const page22A2 = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: blockedReloadNewestMap,
      sessionReadable: false,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()
    expect(page22A2.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: blockedReloadNewestMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(JSON.parse(blockedReloadNewestMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    let readable22a2 = false
    let writable22a2 = false
    let resolve22a2!: (res: Response) => void
    const backBlockedNewest = createUdidResultHarness({
      href: page22A2.fakeWindow.location.href,
      initialHistoryState: page22A2.fakeWindow.history.state,
      sessionMap: blockedReloadNewestMap,
      sessionReadable: () => readable22a2,
      sessionWritable: () => writable22a2,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolve22a2 = resolve
        }),
    })

    readable22a2 = true
    writable22a2 = true
    resolve22a2(new Response(JSON.stringify({ payload: newestPayload }), { status: 200 }))
    await flushMicrotasks()
    expect(backBlockedNewest.ready.hidden).toBe(false)
    expect(backBlockedNewest.udidValue.textContent).toBe('00008110-NEWEST')
    expect(backBlockedNewest.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(JSON.parse(blockedReloadNewestMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEWEST')

    // Subcase A3: concurrent Page C saves EVEN_NEWER after reload lookup starts -> lookupStartedAt prevents NEWEST from overwriting EVEN_NEWER
    const evenNewerParam = encodeQueryPayload({
      udid: '00008110-EVEN-NEWER',
      deviceName: 'Even Newer iPhone',
      product: 'iPhone17,2',
      version: '18.5',
      serial: '',
      imei: '',
      meid: '',
    })
    const concurrentUnlockMap = new Map<string, string>()
    const page22A3 = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: concurrentUnlockMap,
      sessionReadable: false,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: concurrentUnlockMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    let readable22a3 = false
    let writable22a3 = false
    let resolve22a3!: (res: Response) => void
    const backConcurrent = createUdidResultHarness({
      href: page22A3.fakeWindow.location.href,
      initialHistoryState: page22A3.fakeWindow.history.state,
      sessionMap: concurrentUnlockMap,
      sessionReadable: () => readable22a3,
      sessionWritable: () => writable22a3,
      fetchImpl: () =>
        new Promise((resolve) => {
          resolve22a3 = resolve
        }),
    })

    readable22a3 = true
    writable22a3 = true
    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${evenNewerParam}`,
      sessionMap: concurrentUnlockMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()
    expect(JSON.parse(concurrentUnlockMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-EVEN-NEWER')

    resolve22a3(new Response(JSON.stringify({ payload: newestPayload }), { status: 200 }))
    await flushMicrotasks()
    expect(backConcurrent.ready.hidden).toBe(false)
    expect(backConcurrent.udidValue.textContent).toBe('00008110-EVEN-NEWER')
    expect(backConcurrent.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(JSON.parse(concurrentUnlockMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-EVEN-NEWER')

    // Subcase B: fails 500 while blocked, unlocks before Retry
    const blockedRetryMap = new Map<string, string>()
    const page22BInit = createUdidResultHarness({
      href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
      sessionMap: blockedRetryMap,
      sessionReadable: false,
      sessionWritable: false,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
    })
    await flushMicrotasks()

    createUdidResultHarness({
      href: `https://capgo.app/tools/ios-udid-finder/result/?p=${newParam}`,
      sessionMap: blockedRetryMap,
      fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
    })
    await flushMicrotasks()

    let readable22b = false
    let writable22b = false
    let fetchCalls22b = 0
    const backRetryBlocked = createUdidResultHarness({
      href: page22BInit.fakeWindow.location.href,
      initialHistoryState: page22BInit.fakeWindow.history.state,
      sessionMap: blockedRetryMap,
      sessionReadable: () => readable22b,
      sessionWritable: () => writable22b,
      fetchImpl: async () => {
        fetchCalls22b += 1
        return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
      },
    })
    await flushMicrotasks()
    expect(fetchCalls22b).toBe(1)
    expect(backRetryBlocked.errorView!.hidden).toBe(false)

    readable22b = true
    writable22b = true
    await backRetryBlocked.retryLookup!.dispatch('click')
    await flushMicrotasks()
    expect(fetchCalls22b).toBe(1)
    expect(backRetryBlocked.errorView!.hidden).toBe(true)
    expect(backRetryBlocked.ready.hidden).toBe(false)
    expect(backRetryBlocked.udidValue.textContent).toBe('00008110-NEW')
    expect(backRetryBlocked.readyHeading!.focused).toBe(true)
    expect(backRetryBlocked.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/')
    expect(JSON.parse(blockedRetryMap.get('capgo-udid-result') ?? '{}').udid).toBe('00008110-NEW')

    // 23. Refused save during Try again after Page A saved OLD itself advances marker timestamp so reloading A stays empty
    for (const retryCase of [
      {
        retryBody: { payload: null },
        expectedUdidAfterRetry: null,
      },
      {
        retryBody: {
          payload: {
            udid: '00008110-NEW',
            deviceName: 'New iPhone',
            product: 'iPhone16,2',
            version: '18.2',
            serial: '',
            imei: '',
            meid: '',
          },
        },
        expectedUdidAfterRetry: '00008110-NEW',
      },
    ]) {
      const refusedRetryMap = new Map<string, string>()
      let writable23: boolean | ((key: string) => boolean) = true
      let fetchCalls23 = 0
      const page23A = createUdidResultHarness({
        href: `https://capgo.app/tools/ios-udid-finder/result/?p=${sameJsonParam}`,
        sessionMap: refusedRetryMap,
        sessionWritable: (key) => (typeof writable23 === 'function' ? writable23(key) : writable23),
        fetchImpl: async () => {
          fetchCalls23 += 1
          return new Response(JSON.stringify(fetchCalls23 === 1 ? { payload: null } : retryCase.retryBody), { status: 200 })
        },
      })
      await flushMicrotasks()
      expect(page23A.ready.hidden).toBe(false)
      expect(page23A.udidValue.textContent).toBe('00008110-OLD')
      await page23A.dispatchWindow('pagehide', { persisted: true })

      createUdidResultHarness({
        href: 'https://capgo.app/tools/ios-udid-finder/result/?p=corrupt',
        sessionMap: refusedRetryMap,
        fetchImpl: async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }),
      })
      await flushMicrotasks()

      await page23A.dispatchWindow('pageshow', { persisted: true })
      expect(page23A.errorView!.hidden).toBe(false)

      writable23 = (key) => key !== 'capgo-udid-result'
      await page23A.retryLookup!.dispatch('click')
      await flushMicrotasks()
      expect(fetchCalls23).toBe(2)
      expect(page23A.fakeWindow.location.href).toBe('https://capgo.app/tools/ios-udid-finder/result/?p=')
      if (retryCase.expectedUdidAfterRetry) {
        expect(page23A.ready.hidden).toBe(false)
        expect(page23A.udidValue.textContent).toBe(retryCase.expectedUdidAfterRetry)
      } else {
        expect(page23A.ready.hidden).toBe(true)
        expect(page23A.empty.hidden).toBe(false)
      }

      const reload23A = createUdidResultHarness({
        href: page23A.fakeWindow.location.href,
        initialHistoryState: page23A.fakeWindow.history.state,
        sessionMap: refusedRetryMap,
        sessionWritable: (key) => key !== 'capgo-udid-result',
        fetchImpl: async () => new Response(JSON.stringify({ payload: null }), { status: 200 }),
      })
      await flushMicrotasks()
      expect(reload23A.ready.hidden).toBe(true)
      expect(reload23A.empty.hidden).toBe(false)
    }
  })
})
