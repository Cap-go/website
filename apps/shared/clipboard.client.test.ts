import { afterEach, describe, expect, it } from 'bun:test'
import { copyTextToClipboard, fallbackCopyText } from './clipboard.client'

const originalDocument = globalThis.document
const originalNavigator = globalThis.navigator

afterEach(() => {
  globalThis.document = originalDocument
  Object.defineProperty(globalThis, 'navigator', {
    value: originalNavigator,
    configurable: true,
    writable: true,
  })
})

function setupMockDocument(execCommandImpl: (command: string) => boolean) {
  const appended: Array<Record<string, unknown>> = []
  let activeFocusRestores = 0
  const triggerButton = {
    focus() {
      activeFocusRestores += 1
    },
  }
  const body = {
    appendChild(node: Record<string, unknown>) {
      node.parentNode = body
      appended.push(node)
      return node
    },
    removeChild(node: Record<string, unknown>) {
      const idx = appended.indexOf(node)
      if (idx >= 0) appended.splice(idx, 1)
      node.parentNode = null
      return node
    },
  }

  globalThis.document = {
    activeElement: triggerButton,
    body,
    createElement(tag: string) {
      const el: Record<string, unknown> = {
        tagName: tag.toUpperCase(),
        value: '',
        style: {},
        parentNode: null,
        attributes: new Map<string, string>(),
        setAttribute(name: string, value: string) {
          ;(this.attributes as Map<string, string>).set(name, value)
        },
        focus() {},
        select() {},
        remove() {
          if (this.parentNode) {
            body.removeChild(this)
          }
        },
      }
      return el
    },
    execCommand: execCommandImpl,
  } as unknown as Document

  return { appended, getActiveFocusRestores: () => activeFocusRestores }
}

describe('clipboard.client', () => {
  it('uses navigator.clipboard.writeText when available and succeeding', async () => {
    const written: string[] = []
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: async (text: string) => {
            written.push(text)
          },
        },
      },
      configurable: true,
      writable: true,
    })
    const { appended } = setupMockDocument(() => true)

    await copyTextToClipboard('hello capgo')

    expect(written).toEqual(['hello capgo'])
    expect(appended).toHaveLength(0)
  })

  it('falls back to execCommand when navigator.clipboard is unavailable and removes textarea', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true,
    })
    let copiedCommand = ''
    const { appended, getActiveFocusRestores } = setupMockDocument((cmd) => {
      copiedCommand = cmd
      return true
    })

    await copyTextToClipboard('fallback text')

    expect(copiedCommand).toBe('copy')
    expect(appended).toHaveLength(0)
    expect(getActiveFocusRestores()).toBe(1)
  })

  it('falls back to execCommand when writeText rejects and removes textarea', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: async () => {
            throw new Error('NotAllowedError')
          },
        },
      },
      configurable: true,
      writable: true,
    })
    let fallbackCalled = false
    const { appended } = setupMockDocument(() => {
      fallbackCalled = true
      return true
    })

    await copyTextToClipboard('retry via fallback')

    expect(fallbackCalled).toBe(true)
    expect(appended).toHaveLength(0)
  })

  it('removes temporary textarea in finally even when execCommand throws', () => {
    const { appended } = setupMockDocument(() => {
      throw new Error('execCommand crashed')
    })

    expect(() => fallbackCopyText('secret')).toThrow('execCommand crashed')
    expect(appended).toHaveLength(0)
  })

  it('throws and removes temporary textarea when execCommand returns false', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: async () => {
            throw new Error('blocked')
          },
        },
      },
      configurable: true,
      writable: true,
    })
    const { appended } = setupMockDocument(() => false)

    await expect(copyTextToClipboard('fail me')).rejects.toThrow('Copy failed')
    expect(appended).toHaveLength(0)
  })
})
