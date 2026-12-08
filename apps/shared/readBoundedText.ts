export type BoundedBytesResult = { status: 'ok'; bytes: Uint8Array } | { status: 'too_large' } | { status: 'invalid' }
export type BoundedTextResult = { status: 'ok'; text: string } | { status: 'too_large' } | { status: 'invalid' }

function concatChunks(chunks: Uint8Array[], totalBytes: number): Uint8Array {
  const merged = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

async function readStreamBoundedBytes(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<BoundedBytesResult> {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {})
        return { status: 'too_large' }
      }
      chunks.push(value)
    }
  } catch {
    return { status: 'invalid' }
  }
  return { status: 'ok', bytes: concatChunks(chunks, totalBytes) }
}

export async function readBoundedBytes(request: Request, maxBytes: number): Promise<BoundedBytesResult> {
  const contentLengthHeader = request.headers.get('content-length')
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return { status: 'too_large' }
  }
  if (request.body) return readStreamBoundedBytes(request.body, maxBytes)
  try {
    const bytes = new Uint8Array(await request.arrayBuffer())
    if (bytes.byteLength > maxBytes) return { status: 'too_large' }
    return { status: 'ok', bytes }
  } catch {
    return { status: 'invalid' }
  }
}

export async function readBoundedText(request: Request, maxBytes: number): Promise<BoundedTextResult> {
  const result = await readBoundedBytes(request, maxBytes)
  if (result.status !== 'ok') return result
  return { status: 'ok', text: new TextDecoder().decode(result.bytes) }
}
