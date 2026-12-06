import { afterEach, describe, expect, it } from 'bun:test'
import { bindTailwindCapacitorDemoTheme } from './tailwindCapacitorDemoTheme.client'

type Listener = (event?: unknown) => void

class FakeClassList {
  private classes = new Set<string>()

  toggle(name: string, force?: boolean) {
    if (force === undefined) {
      if (this.classes.has(name)) {
        this.classes.delete(name)
        return false
      }
      this.classes.add(name)
      return true
    }
    if (force) this.classes.add(name)
    else this.classes.delete(name)
    return force
  }

  contains(name: string) {
    return this.classes.has(name)
  }
}

class FakeButton {
  dataset: Record<string, string>
  attributes = new Map<string, string>()
  classList = new FakeClassList()
  listeners = new Map<string, Listener[]>()

  constructor(dataset: Record<string, string>) {
    this.dataset = dataset
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  addEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  click() {
    for (const listener of this.listeners.get('click') ?? []) {
      listener()
    }
  }
}

class FakeIframe {
  dataset: Record<string, string>
  attributes = new Map<string, string>()
  srcSetCount = 0
  messages: Array<{ data: unknown; origin: string }> = []
  listeners = new Map<string, Listener[]>()
  contentWindow = {
    postMessage: (data: unknown, origin: string) => {
      this.messages.push({ data, origin })
    },
  }

  constructor(initialSrc: string, state: string) {
    this.attributes.set('src', initialSrc)
    this.dataset = { tcState: state }
  }

  get src() {
    return this.attributes.get('src') ?? ''
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string) {
    if (name === 'src') this.srcSetCount += 1
    this.attributes.set(name, value)
  }

  addEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }
}

const originalWindow = globalThis.window
const originalLocalStorage = globalThis.localStorage

afterEach(() => {
  globalThis.window = originalWindow
  Object.defineProperty(globalThis, 'localStorage', {
    value: originalLocalStorage,
    configurable: true,
    writable: true,
  })
})

function setupHarness(options: { initialSrc: string; storage?: Pick<Storage, 'getItem' | 'setItem'> }) {
  globalThis.window = {
    location: { origin: 'https://capgo.app' },
  } as unknown as Window & typeof globalThis

  Object.defineProperty(globalThis, 'localStorage', {
    value: options.storage ?? {
      getItem: () => null,
      setItem: () => {},
    },
    configurable: true,
    writable: true,
  })

  const iosBtn = new FakeButton({ tcPlatform: 'ios' })
  const materialBtn = new FakeButton({ tcPlatform: 'material' })
  const lightBtn = new FakeButton({ tcDark: '0' })
  const darkBtn = new FakeButton({ tcDark: '1' })
  const iframe = new FakeIframe(options.initialSrc, 'default')

  const root = {
    querySelectorAll(selector: string) {
      if (selector === 'iframe.tc-demo-state-iframe') return [iframe]
      if (selector === '[data-tc-platform]') return [iosBtn, materialBtn]
      if (selector === '[data-tc-dark]') return [lightBtn, darkBtn]
      return []
    },
  } as unknown as HTMLElement

  return { root, iosBtn, materialBtn, lightBtn, darkBtn, iframe }
}

describe('bindTailwindCapacitorDemoTheme', () => {
  it('does not reload iframes on initial bind when src already matches default theme', () => {
    const { root, iframe } = setupHarness({
      initialSrc: '/plugins/tailwind-capacitor/demo/shell/?slug=button&state=default&platform=ios&dark=0',
    })

    bindTailwindCapacitorDemoTheme(root, 'button')

    expect(iframe.srcSetCount).toBe(0)
  })

  it('updates iframe src on initial bind only when stored theme differs from rendered src', () => {
    const store = new Map<string, string>([
      ['tc-demo-platform', 'material'],
      ['tc-demo-dark', '1'],
    ])
    const { root, iframe, materialBtn, darkBtn } = setupHarness({
      initialSrc: '/plugins/tailwind-capacitor/demo/shell/?slug=button&state=default&platform=ios&dark=0',
      storage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value)
        },
      },
    })

    bindTailwindCapacitorDemoTheme(root, 'button')

    expect(iframe.srcSetCount).toBe(1)
    expect(iframe.getAttribute('src')).toBe('/plugins/tailwind-capacitor/demo/shell/?slug=button&state=default&platform=material&dark=1')
    expect(materialBtn.getAttribute('aria-pressed')).toBe('true')
    expect(darkBtn.getAttribute('aria-pressed')).toBe('true')
  })

  it('degrades gracefully when localStorage throws SecurityError', () => {
    const { root, iframe, materialBtn, darkBtn } = setupHarness({
      initialSrc: '/plugins/tailwind-capacitor/demo/shell/?slug=button&state=default&platform=ios&dark=0',
      storage: {
        getItem: () => {
          throw new Error('SecurityError')
        },
        setItem: () => {
          throw new Error('QuotaExceededError')
        },
      },
    })

    expect(() => bindTailwindCapacitorDemoTheme(root, 'button')).not.toThrow()
    expect(iframe.srcSetCount).toBe(0)

    expect(() => materialBtn.click()).not.toThrow()
    expect(materialBtn.getAttribute('aria-pressed')).toBe('true')
    expect(iframe.getAttribute('src')).toBe('/plugins/tailwind-capacitor/demo/shell/?slug=button&state=default&platform=material&dark=0')

    expect(() => darkBtn.click()).not.toThrow()
    expect(darkBtn.getAttribute('aria-pressed')).toBe('true')
    expect(iframe.getAttribute('src')).toBe('/plugins/tailwind-capacitor/demo/shell/?slug=button&state=default&platform=material&dark=1')
  })
})
