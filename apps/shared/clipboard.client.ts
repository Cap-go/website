export function fallbackCopyText(value: string): void {
  const previousActiveElement = document.activeElement as { focus?: () => void } | null
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', 'true')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)

  try {
    textarea.focus()
    textarea.select()
    const legacyCopy = Reflect.get(document, 'execCommand')
    const copied = typeof legacyCopy === 'function' ? legacyCopy.call(document, 'copy') : false
    if (!copied) {
      throw new Error('Copy failed')
    }
  } finally {
    textarea.remove()
    if (previousActiveElement && previousActiveElement !== textarea && typeof previousActiveElement.focus === 'function') {
      previousActiveElement.focus()
    }
  }
}

export async function copyTextToClipboard(value: string): Promise<void> {
  if (!navigator.clipboard?.writeText) {
    fallbackCopyText(value)
    return
  }

  try {
    await navigator.clipboard.writeText(value)
  } catch {
    fallbackCopyText(value)
  }
}
