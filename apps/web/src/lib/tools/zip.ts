// Zero-dependency browser & Bun/Node-compatible ZIP reader and writer.
// Supports STORE (0) and DEFLATE (8) entries for IPA, APK, AAB inspection and asset ZIP exports.

export interface ZipEntryInfo {
  name: string
  compressionMethod: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
  crc32: number
}

export interface ZipWriteEntry {
  name: string
  data: Uint8Array
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minOffset = Math.max(0, bytes.length - 65557)
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      return i
    }
  }
  return -1
}

export function listZipEntries(bytes: Uint8Array): ZipEntryInfo[] {
  const eocdOffset = findEndOfCentralDirectory(bytes)
  if (eocdOffset < 0) {
    throw new Error('This file is not a valid ZIP archive (.ipa, .apk, or .aab).')
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const entryCount = view.getUint16(eocdOffset + 10, true)
  const centralDirOffset = view.getUint32(eocdOffset + 16, true)

  const decoder = new TextDecoder('utf-8', { fatal: false })
  const entries: ZipEntryInfo[] = []
  let offset = centralDirOffset

  for (let i = 0; i < entryCount && offset + 46 <= bytes.length; i += 1) {
    const signature = view.getUint32(offset, true)
    if (signature !== 0x02014b50) break

    const compressionMethod = view.getUint16(offset + 10, true)
    const crc = view.getUint32(offset + 16, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const uncompressedSize = view.getUint32(offset + 24, true)
    const fileNameLen = view.getUint16(offset + 28, true)
    const extraLen = view.getUint16(offset + 30, true)
    const commentLen = view.getUint16(offset + 32, true)
    const localHeaderOffset = view.getUint32(offset + 42, true)

    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + fileNameLen))
    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      crc32: crc,
    })

    offset += 46 + fileNameLen + extraLen + commentLen
  }

  return entries
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new DecompressionStream('deflate-raw')
    const writer = stream.writable.getWriter()
    const writePromise = writer.write(compressed as BufferSource).then(() => writer.close())
    const response = new Response(stream.readable)
    const [buffer] = await Promise.all([response.arrayBuffer(), writePromise])
    return new Uint8Array(buffer)
  }
  throw new Error('Browser DecompressionStream is required to decompress deflate entries.')
}

export async function extractZipEntry(bytes: Uint8Array, entry: ZipEntryInfo): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const localOffset = entry.localHeaderOffset
  if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
    throw new Error(`Invalid ZIP local header for ${entry.name}.`)
  }
  const nameLen = view.getUint16(localOffset + 26, true)
  const extraLen = view.getUint16(localOffset + 28, true)
  const dataStart = localOffset + 30 + nameLen + extraLen
  const dataEnd = dataStart + entry.compressedSize
  if (dataEnd > bytes.length) {
    throw new Error(`Truncated ZIP entry data for ${entry.name}.`)
  }
  const raw = bytes.subarray(dataStart, dataEnd)

  if (entry.compressionMethod === 0) {
    return new Uint8Array(raw)
  }
  if (entry.compressionMethod === 8) {
    return await inflateRaw(raw)
  }
  throw new Error(`Unsupported ZIP compression method (${entry.compressionMethod}) for ${entry.name}.`)
}

export function createZipArchive(entries: ZipWriteEntry[]): Uint8Array {
  const encoder = new TextEncoder()
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let localOffset = 0

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name)
    const data = entry.data
    const checksum = crc32(data)

    const localHeader = new Uint8Array(30 + nameBytes.length)
    const localView = new DataView(localHeader.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    localView.setUint16(6, 0x0800, true) // UTF-8
    localView.setUint16(8, 0, true) // STORE
    localView.setUint16(10, 0, true)
    localView.setUint16(12, 0x5421, true)
    localView.setUint32(14, checksum, true)
    localView.setUint32(18, data.length, true)
    localView.setUint32(22, data.length, true)
    localView.setUint16(26, nameBytes.length, true)
    localView.setUint16(28, 0, true)
    localHeader.set(nameBytes, 30)

    localParts.push(localHeader, data)

    const centralHeader = new Uint8Array(46 + nameBytes.length)
    const centralView = new DataView(centralHeader.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0x0800, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint16(12, 0, true)
    centralView.setUint16(14, 0x5421, true)
    centralView.setUint32(16, checksum, true)
    centralView.setUint32(20, data.length, true)
    centralView.setUint32(24, data.length, true)
    centralView.setUint16(28, nameBytes.length, true)
    centralView.setUint16(30, 0, true)
    centralView.setUint16(32, 0, true)
    centralView.setUint16(34, 0, true)
    centralView.setUint16(36, 0, true)
    centralView.setUint32(38, 0, true)
    centralView.setUint32(42, localOffset, true)
    centralHeader.set(nameBytes, 46)

    centralParts.push(centralHeader)
    localOffset += localHeader.length + data.length
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  eocdView.setUint32(0, 0x06054b50, true)
  eocdView.setUint16(4, 0, true)
  eocdView.setUint16(6, 0, true)
  eocdView.setUint16(8, entries.length, true)
  eocdView.setUint16(10, entries.length, true)
  eocdView.setUint32(12, centralSize, true)
  eocdView.setUint32(16, localOffset, true)
  eocdView.setUint16(20, 0, true)

  const totalLength = localOffset + centralSize + eocd.length
  const output = new Uint8Array(totalLength)
  let cursor = 0
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor)
    cursor += part.length
  }
  return output
}
