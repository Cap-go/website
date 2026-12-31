export type ToolMessageParams = Record<string, string | number>

export interface ToolTranslator {
  t: (key: string, params?: ToolMessageParams) => string
}

export function interpolateToolMessage(template: string, params?: ToolMessageParams): string {
  if (!params) return template
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, token: string) => {
    const value = params[token]
    return value === undefined ? match : String(value)
  })
}

export function readToolMessages(container: ParentNode | null | undefined): Record<string, string> {
  const messages: Record<string, string> = {}
  if (!container) return messages
  const nodes = container.querySelectorAll<HTMLElement>('[data-tool-key]')
  for (const node of nodes) {
    const key = node.dataset.toolKey
    if (!key) continue
    messages[key] = (node.textContent ?? '').trim()
  }
  return messages
}

export function createToolTranslator(fallbacks: Record<string, string>, containerId = 'tool-i18n'): ToolTranslator {
  const container = typeof document !== 'undefined' ? document.getElementById(containerId) : null
  const localized = readToolMessages(container)

  return {
    t(key: string, params?: ToolMessageParams): string {
      const template = localized[key] || fallbacks[key] || key
      return interpolateToolMessage(template, params)
    },
  }
}
