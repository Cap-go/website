import { describe, expect, it } from 'bun:test'
import { bindTailwindCapacitorInstallTabs } from './tailwindCapacitorInstallTabs.client'
import { FakeClassList } from './test/fakeDom'

type Listener = (event: any) => void

class FakeTabElement {
  dataset: Record<string, string> = {}
  attributes = new Map<string, string>()
  classList: FakeClassList
  listeners = new Map<string, Listener[]>()
  hidden = false
  focused = false
  tabs: FakeTabElement[] = []
  panels: FakeTabElement[] = []

  constructor(classes: string[] = []) {
    this.classList = new FakeClassList(classes)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value))
  }

  addEventListener(type: string, fn: Listener) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }

  dispatch(type: string, event: Record<string, unknown> = {}) {
    const payload = { preventDefault() {}, ...event }
    for (const fn of this.listeners.get(type) ?? []) {
      fn(payload)
    }
  }

  focus() {
    this.focused = true
  }

  querySelectorAll(selector: string) {
    if (selector === '[data-tab]') return this.tabs
    if (selector === '[data-panel]') return this.panels
    return []
  }
}

function createInstallTabsRoot(mode: 'web' | 'docs') {
  const root = new FakeTabElement()
  const ids = ['vue', 'react', 'angular']
  root.tabs = ids.map((id, index) => {
    const tab = new FakeTabElement()
    tab.dataset.tab = id
    tab.setAttribute('aria-selected', String(index === 0))
    return tab
  })
  root.panels = ids.map((id, index) => {
    const panel = new FakeTabElement(index === 0 ? [] : ['hidden'])
    panel.dataset.panel = id
    panel.hidden = index !== 0
    return panel
  })
  bindTailwindCapacitorInstallTabs(root as unknown as HTMLElement, mode)
  return root
}

describe('bindTailwindCapacitorInstallTabs', () => {
  it('sets roving tabindex, updates panel.hidden on click, and guards against double binding', () => {
    const root = createInstallTabsRoot('web')
    expect(root.dataset.tcTabsBound).toBe('true')
    expect(root.tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    expect(root.panels.map((p) => p.hidden)).toEqual([false, true, true])

    // Second bind call must be a no-op
    const listenerCountBefore = root.tabs[0].listeners.get('click')?.length ?? 0
    bindTailwindCapacitorInstallTabs(root as unknown as HTMLElement, 'web')
    expect(root.tabs[0].listeners.get('click')?.length).toBe(listenerCountBefore)

    root.tabs[1].dispatch('click')
    expect(root.tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
    expect(root.tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '0', '-1'])
    expect(root.panels.map((p) => p.hidden)).toEqual([true, false, true])
    expect(root.panels.map((p) => p.classList.contains('hidden'))).toEqual([true, false, true])
    expect(root.tabs[1].classList.contains('border-blue-400/40')).toBe(true)
    expect(root.tabs[0].classList.contains('border-white/15')).toBe(true)
  })

  it('supports ArrowRight, ArrowLeft, Home, and End keyboard navigation in docs mode', () => {
    const root = createInstallTabsRoot('docs')

    let prevented = false
    root.tabs[0].dispatch('keydown', {
      key: 'ArrowRight',
      preventDefault: () => {
        prevented = true
      },
    })
    expect(prevented).toBe(true)
    expect(root.tabs[1].focused).toBe(true)
    expect(root.tabs[1].getAttribute('aria-selected')).toBe('true')
    expect(root.tabs[1].getAttribute('tabindex')).toBe('0')
    expect(root.tabs[1].classList.contains('selected')).toBe(true)
    expect(root.panels[1].hidden).toBe(false)

    root.tabs[1].dispatch('keydown', { key: 'End' })
    expect(root.tabs[2].focused).toBe(true)
    expect(root.tabs[2].getAttribute('aria-selected')).toBe('true')
    expect(root.panels[2].hidden).toBe(false)

    root.tabs[2].dispatch('keydown', { key: 'ArrowRight' })
    expect(root.tabs[0].focused).toBe(true)
    expect(root.tabs[0].getAttribute('aria-selected')).toBe('true')

    root.tabs[0].dispatch('keydown', { key: 'ArrowLeft' })
    expect(root.tabs[2].getAttribute('aria-selected')).toBe('true')

    root.tabs[2].dispatch('keydown', { key: 'Home' })
    expect(root.tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(root.tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
  })
})
