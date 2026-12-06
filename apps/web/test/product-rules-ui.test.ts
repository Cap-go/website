import { canParse, compare, parse } from '@std/semver'
import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { extractLastScript as extractAstroScript, FakeClassList } from '../../shared/test/fakeDom'
import { formatPercent } from '../src/lib/formatPercent'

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
})
