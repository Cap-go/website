import { copyTextToClipboard } from '../../../shared/clipboard.client'

export interface DownloadableFile {
  fileName: string
  mimeType: string
  encoding: 'text' | 'base64'
  content: string
}

export interface CopyButtonFeedbackOptions {
  copiedLabel: string
  defaultLabel: string
  failedLabel?: string
  resetMs?: number
}

const copyFeedbackTimers = new WeakMap<HTMLButtonElement, number>()

export async function copyTextWithButtonFeedback(
  text: string,
  button: HTMLButtonElement | null,
  { copiedLabel, defaultLabel, failedLabel = 'Copy failed', resetMs = 1600 }: CopyButtonFeedbackOptions,
): Promise<boolean> {
  let succeeded = false
  try {
    await copyTextToClipboard(text)
    succeeded = true
  } catch {
    succeeded = false
  }

  if (button) {
    const existingTimer = copyFeedbackTimers.get(button)
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer)
    }
    button.textContent = succeeded ? copiedLabel : failedLabel
    const nextTimer = window.setTimeout(() => {
      if (copyFeedbackTimers.get(button) === nextTimer) {
        copyFeedbackTimers.delete(button)
        button.textContent = defaultLabel
      }
    }, resetMs)
    copyFeedbackTimers.set(button, nextTimer)
  }

  return succeeded
}

export function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

export function decodeBase64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new Blob([bytes], { type: mimeType })
}

export function downloadFile(file: DownloadableFile): void {
  const blob = file.encoding === 'base64' ? decodeBase64ToBlob(file.content, file.mimeType) : new Blob([file.content], { type: file.mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.fileName
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

const TOOL_REQUEST_TIMEOUT_MS = 30_000
const TIMEOUT_ERROR_MESSAGE = 'The request timed out. Please try again.'

function isTimeoutError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')
}

export async function postJson<TResponse>(url: string, body: Record<string, unknown>, timeoutMs = TOOL_REQUEST_TIMEOUT_MS): Promise<TResponse> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    if (isTimeoutError(error)) {
      throw new Error(TIMEOUT_ERROR_MESSAGE)
    }
    throw error
  }

  const payload = await response.json().catch((error) => {
    if (isTimeoutError(error)) {
      throw new Error(TIMEOUT_ERROR_MESSAGE)
    }
    return null
  })

  if (!response.ok) {
    const message = payload && typeof payload.error === 'string' ? payload.error : 'The request failed. Please review your values and try again.'
    throw new Error(message)
  }

  if (payload === null) {
    throw new Error('The server returned an empty or invalid JSON response.')
  }

  return payload as TResponse
}
