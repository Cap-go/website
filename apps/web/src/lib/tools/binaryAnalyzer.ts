import { extractZipEntry, listZipEntries, type ZipEntryInfo } from '@/lib/tools/zip'

export type MobilePackageFormat = 'ipa' | 'apk' | 'aab' | 'unknown'

export interface Elf16KbResult {
  isElf64: boolean
  minLoadAlign: number
  aligned16Kb: boolean
}

export interface ElfLibraryAuditEntry {
  path: string
  abi: string
  size: number
  isElf64: boolean
  minLoadAlign: number
  aligned16Kb: boolean
}

export interface Elf16KbAudit {
  applicable: boolean
  checkedCount: number
  passedCount: number
  failedCount: number
  allCompliant: boolean
  libraries: ElfLibraryAuditEntry[]
}

export interface PackagePermission {
  key: string
  description?: string
}

export interface PackageLargestFile {
  name: string
  compressedSize: number
  uncompressedSize: number
  percentOfTotal: number
}

export interface AndroidManifestInfo {
  strings: string[]
  packageName: string | null
  versionName: string | null
  versionCode: string | null
  minSdkVersion: string | null
  targetSdkVersion: string | null
  permissions: string[]
}

export interface MobilePackageAnalysis {
  format: MobilePackageFormat
  fileName: string
  totalBytes: number
  uncompressedBytes: number
  fileCount: number
  bundleId: string | null
  appName: string | null
  version: string | null
  buildNumber: string | null
  minOsVersion: string | null
  targetSdkVersion: string | null
  permissions: PackagePermission[]
  frameworks: string[]
  capgoPlugins: string[]
  elf16KbAudit: Elf16KbAudit
  largestFiles: PackageLargestFile[]
  warnings: string[]
}

export type PlistValue = string | number | boolean | null | Date | Uint8Array | PlistValue[] | { [key: string]: PlistValue }

const ELF_16KB_ALIGNMENT = 16384
const PT_LOAD = 1
const MAX_PLIST_DEPTH = 64

function readUintBE(bytes: Uint8Array, offset: number, length: number): number {
  let value = 0
  for (let i = 0; i < length; i += 1) {
    value = value * 256 + bytes[offset + i]
  }
  return value
}

function readBigUint64(view: DataView, offset: number, littleEndian: boolean): bigint {
  const low = littleEndian ? view.getUint32(offset, true) : view.getUint32(offset + 4, false)
  const high = littleEndian ? view.getUint32(offset + 4, true) : view.getUint32(offset, false)
  return (BigInt(high) << 32n) | BigInt(low)
}

function decodeUtf16BE(bytes: Uint8Array): string {
  const codeUnits: number[] = []
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    codeUnits.push((bytes[i] << 8) | bytes[i + 1])
  }
  let result = ''
  const chunkSize = 4096
  for (let i = 0; i < codeUnits.length; i += chunkSize) {
    result += String.fromCharCode(...codeUnits.slice(i, i + chunkSize))
  }
  return result
}

function decodeUtf16LE(bytes: Uint8Array): string {
  const codeUnits: number[] = []
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    codeUnits.push(bytes[i] | (bytes[i + 1] << 8))
  }
  let result = ''
  const chunkSize = 4096
  for (let i = 0; i < codeUnits.length; i += chunkSize) {
    result += String.fromCharCode(...codeUnits.slice(i, i + chunkSize))
  }
  return result
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
}

function parseXmlPlist(xmlText: string): Record<string, PlistValue> {
  const stripped = xmlText
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  const tagRegex = /<\/?([A-Za-z0-9:_-]+)(?:\s[^<>]*?)?\s*(\/?)>/g
  interface Token {
    type: 'open' | 'close' | 'self'
    name: string
    start: number
    end: number
  }
  const tokens: Token[] = []
  let match: RegExpExecArray | null
  while ((match = tagRegex.exec(stripped)) !== null) {
    const raw = match[0]
    const name = match[1]
    const isClose = raw.startsWith('</')
    const isSelf = !isClose && raw.endsWith('/>')
    tokens.push({
      type: isClose ? 'close' : isSelf ? 'self' : 'open',
      name,
      start: match.index,
      end: match.index + raw.length,
    })
  }

  let cursor = 0

  function parseValue(depth: number): PlistValue {
    if (depth > MAX_PLIST_DEPTH || cursor >= tokens.length) return null
    const token = tokens[cursor]
    cursor += 1

    if (token.type === 'self') {
      if (token.name === 'true') return true
      if (token.name === 'false') return false
      if (token.name === 'dict') return {}
      if (token.name === 'array') return []
      if (token.name === 'string') return ''
      return null
    }

    if (token.type !== 'open') return null

    if (token.name === 'dict') {
      const obj: Record<string, PlistValue> = {}
      while (cursor < tokens.length) {
        const next = tokens[cursor]
        if (next.type === 'close' && next.name === 'dict') {
          cursor += 1
          break
        }
        if (next.type === 'open' && next.name === 'key') {
          cursor += 1
          const closeKey = tokens[cursor]
          const keyText = closeKey ? decodeXmlEntities(stripped.slice(next.end, closeKey.start).trim()) : ''
          if (closeKey && closeKey.type === 'close' && closeKey.name === 'key') {
            cursor += 1
          }
          obj[keyText] = parseValue(depth + 1)
        } else {
          cursor += 1
        }
      }
      return obj
    }

    if (token.name === 'array') {
      const arr: PlistValue[] = []
      while (cursor < tokens.length) {
        const next = tokens[cursor]
        if (next.type === 'close' && next.name === 'array') {
          cursor += 1
          break
        }
        arr.push(parseValue(depth + 1))
      }
      return arr
    }

    const closeTok = tokens[cursor]
    const innerText = closeTok ? stripped.slice(token.end, closeTok.start) : ''
    if (closeTok && closeTok.type === 'close' && closeTok.name === token.name) {
      cursor += 1
    }

    switch (token.name) {
      case 'string':
      case 'date':
      case 'data':
        return decodeXmlEntities(innerText.trim())
      case 'integer':
        return Number.parseInt(innerText.trim(), 10)
      case 'real':
        return Number.parseFloat(innerText.trim())
      case 'true':
        return true
      case 'false':
        return false
      default:
        return decodeXmlEntities(innerText.trim())
    }
  }

  const plistIdx = tokens.findIndex((t) => t.type === 'open' && t.name === 'plist')
  if (plistIdx >= 0) {
    cursor = plistIdx + 1
  }
  const root = parseValue(0)
  if (root && typeof root === 'object' && !Array.isArray(root) && !(root instanceof Date) && !(root instanceof Uint8Array)) {
    return root
  }
  return {}
}

/**
 * Pure-TS Apple binary plist (`bplist00`) parser with automatic XML plist fallback.
 */
export function parseBinaryPlist(bytes: Uint8Array): Record<string, PlistValue> {
  if (bytes.length < 8) {
    return {}
  }

  const magic = String.fromCharCode(...bytes.subarray(0, 8))
  if (!magic.startsWith('bplist0')) {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    if (text.includes('<plist') || text.includes('<dict')) {
      return parseXmlPlist(text)
    }
    return {}
  }

  if (bytes.length < 40) {
    throw new Error('Truncated binary plist trailer.')
  }

  const trailerOffset = bytes.length - 32
  const offsetIntSize = bytes[trailerOffset + 6]
  const objectRefSize = bytes[trailerOffset + 7]
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const numObjects = Number(readBigUint64(view, trailerOffset + 8, false))
  const topObject = Number(readBigUint64(view, trailerOffset + 16, false))
  const offsetTableOffset = Number(readBigUint64(view, trailerOffset + 24, false))

  if (offsetIntSize < 1 || offsetIntSize > 8 || objectRefSize < 1 || objectRefSize > 8 || numObjects <= 0 || offsetTableOffset + numObjects * offsetIntSize > trailerOffset) {
    throw new Error('Invalid binary plist header or offset table.')
  }

  const offsets: number[] = []
  for (let i = 0; i < numObjects; i += 1) {
    offsets.push(readUintBE(bytes, offsetTableOffset + i * offsetIntSize, offsetIntSize))
  }

  const asciiDecoder = new TextDecoder('ascii', { fatal: false })

  function readLength(pos: number, lowNibble: number): { length: number; nextPos: number } {
    if (lowNibble !== 0x0f) {
      return { length: lowNibble, nextPos: pos }
    }
    const marker = bytes[pos]
    const intType = (marker & 0xf0) >> 4
    const intPow = marker & 0x0f
    if (intType !== 0x1) {
      throw new Error('Expected integer length marker in binary plist.')
    }
    const byteCount = 1 << intPow
    const length = readUintBE(bytes, pos + 1, byteCount)
    return { length, nextPos: pos + 1 + byteCount }
  }

  function parseObject(index: number, depth: number): PlistValue {
    if (depth > MAX_PLIST_DEPTH || index < 0 || index >= numObjects) return null
    const pos = offsets[index]
    if (pos === undefined || pos >= offsetTableOffset) return null

    const marker = bytes[pos]
    const objType = (marker & 0xf0) >> 4
    const objInfo = marker & 0x0f

    switch (objType) {
      case 0x0: {
        if (objInfo === 0x0) return null
        if (objInfo === 0x8) return false
        if (objInfo === 0x9) return true
        return null
      }
      case 0x1: {
        const byteCount = 1 << objInfo
        if (byteCount === 8) {
          const big = view.getBigInt64(pos + 1, false)
          return Number(big)
        }
        return readUintBE(bytes, pos + 1, byteCount)
      }
      case 0x2: {
        const byteCount = 1 << objInfo
        if (byteCount === 4) return view.getFloat32(pos + 1, false)
        if (byteCount === 8) return view.getFloat64(pos + 1, false)
        return 0
      }
      case 0x3: {
        const secondsSince2001 = view.getFloat64(pos + 1, false)
        const appleEpochMs = Date.UTC(2001, 0, 1, 0, 0, 0)
        return new Date(appleEpochMs + secondsSince2001 * 1000).toISOString()
      }
      case 0x4: {
        const { length, nextPos } = readLength(pos + 1, objInfo)
        return bytes.slice(nextPos, nextPos + length)
      }
      case 0x5: {
        const { length, nextPos } = readLength(pos + 1, objInfo)
        return asciiDecoder.decode(bytes.subarray(nextPos, nextPos + length))
      }
      case 0x6: {
        const { length, nextPos } = readLength(pos + 1, objInfo)
        return decodeUtf16BE(bytes.subarray(nextPos, nextPos + length * 2))
      }
      case 0x8: {
        const byteCount = objInfo + 1
        return readUintBE(bytes, pos + 1, byteCount)
      }
      case 0xa:
      case 0xc: {
        const { length, nextPos } = readLength(pos + 1, objInfo)
        const items: PlistValue[] = []
        for (let i = 0; i < length; i += 1) {
          const ref = readUintBE(bytes, nextPos + i * objectRefSize, objectRefSize)
          items.push(parseObject(ref, depth + 1))
        }
        return items
      }
      case 0xd: {
        const { length, nextPos } = readLength(pos + 1, objInfo)
        const dict: Record<string, PlistValue> = {}
        const valsStart = nextPos + length * objectRefSize
        for (let i = 0; i < length; i += 1) {
          const keyRef = readUintBE(bytes, nextPos + i * objectRefSize, objectRefSize)
          const valRef = readUintBE(bytes, valsStart + i * objectRefSize, objectRefSize)
          const keyVal = parseObject(keyRef, depth + 1)
          const val = parseObject(valRef, depth + 1)
          if (typeof keyVal === 'string') {
            dict[keyVal] = val
          }
        }
        return dict
      }
      default:
        return null
    }
  }

  const root = parseObject(topObject, 0)
  if (root && typeof root === 'object' && !Array.isArray(root) && !(root instanceof Date) && !(root instanceof Uint8Array)) {
    return root
  }
  return {}
}

function readUtf8StringFromAxmlPool(bytes: Uint8Array, offset: number): string {
  let cursor = offset
  // Skip UTF-16 character length varint (1 or 2 bytes)
  const firstCharLen = bytes[cursor]
  cursor += (firstCharLen & 0x80) !== 0 ? 2 : 1
  // Read UTF-8 byte length varint (1 or 2 bytes)
  let byteLen = bytes[cursor]
  cursor += 1
  if ((byteLen & 0x80) !== 0) {
    byteLen = ((byteLen & 0x7f) << 8) | bytes[cursor]
    cursor += 1
  }
  const end = Math.min(bytes.length, cursor + byteLen)
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(cursor, end))
}

function readUtf16StringFromAxmlPool(bytes: Uint8Array, view: DataView, offset: number): string {
  if (offset + 2 > bytes.length) return ''
  let charLen = view.getUint16(offset, true)
  let cursor = offset + 2
  if ((charLen & 0x8000) !== 0) {
    if (cursor + 2 > bytes.length) return ''
    charLen = ((charLen & 0x7fff) << 16) | view.getUint16(cursor, true)
    cursor += 2
  }
  const end = Math.min(bytes.length, cursor + charLen * 2)
  return decodeUtf16LE(bytes.subarray(cursor, end))
}

function extractReadableStrings(bytes: Uint8Array): string[] {
  const results = new Set<string>()
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  const matches = text.match(/[A-Za-z0-9._:@/-]{4,}/g) ?? []
  for (const token of matches) {
    results.add(token)
  }
  return [...results]
}

function parsePlainAndroidManifestXml(xml: string): AndroidManifestInfo {
  const packageMatch = xml.match(/\bpackage\s*=\s*"([^"]+)"/)
  const versionNameMatch = xml.match(/\bandroid:versionName\s*=\s*"([^"]+)"/)
  const versionCodeMatch = xml.match(/\bandroid:versionCode\s*=\s*"([^"]+)"/)
  const minSdkMatch = xml.match(/\bandroid:minSdkVersion\s*=\s*"([^"]+)"/)
  const targetSdkMatch = xml.match(/\bandroid:targetSdkVersion\s*=\s*"([^"]+)"/)

  const permissions = new Set<string>()
  const permRegex = /<uses-permission[^>]*android:name\s*=\s*"([^"]+)"/g
  let m: RegExpExecArray | null
  while ((m = permRegex.exec(xml)) !== null) {
    permissions.add(m[1])
  }

  const strings = new Set<string>()
  const quotedRegex = /"([^"]{2,})"/g
  while ((m = quotedRegex.exec(xml)) !== null) {
    strings.add(m[1])
  }

  return {
    strings: [...strings],
    packageName: packageMatch?.[1] ?? null,
    versionName: versionNameMatch?.[1] ?? null,
    versionCode: versionCodeMatch?.[1] ?? null,
    minSdkVersion: minSdkMatch?.[1] ?? null,
    targetSdkVersion: targetSdkMatch?.[1] ?? null,
    permissions: [...permissions].sort((a, b) => a.localeCompare(b)),
  }
}

/**
 * Pure-TS Android Binary XML (`AXML`) string-pool and manifest attribute parser,
 * with plain-XML and Protobuf-AAB string extraction fallbacks.
 */
export function parseAndroidBinaryXmlStrings(bytes: Uint8Array): AndroidManifestInfo {
  if (bytes.length < 8) {
    return {
      strings: [],
      packageName: null,
      versionName: null,
      versionCode: null,
      minSdkVersion: null,
      targetSdkVersion: null,
      permissions: [],
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const rootType = view.getUint16(0, true)

  // Plain text XML fallback
  if (bytes[0] === 0x3c) {
    const xml = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    if (xml.includes('<manifest')) {
      return parsePlainAndroidManifestXml(xml)
    }
  }

  // Binary AXML: RES_XML_TYPE = 0x0003
  if (rootType === 0x0003) {
    const headerSize = view.getUint16(2, true)
    const strings: string[] = []
    let packageName: string | null = null
    let versionName: string | null = null
    let versionCode: string | null = null
    let minSdkVersion: string | null = null
    let targetSdkVersion: string | null = null
    const permissions = new Set<string>()

    let offset = headerSize
    let sawStartElement = false
    while (offset + 8 <= bytes.length) {
      const chunkType = view.getUint16(offset, true)
      const chunkHeaderSize = view.getUint16(offset + 2, true)
      const chunkSize = view.getUint32(offset + 4, true)
      if (chunkSize < 8 || offset + chunkSize > bytes.length) break

      // RES_STRING_POOL_TYPE = 0x0001
      if (chunkType === 0x0001 && offset + 28 <= bytes.length) {
        const stringCount = view.getUint32(offset + 8, true)
        const flags = view.getUint32(offset + 16, true)
        const stringsStart = view.getUint32(offset + 20, true)
        const isUtf8 = (flags & 0x0100) !== 0
        const offsetsBase = offset + chunkHeaderSize
        const dataBase = offset + stringsStart

        for (let i = 0; i < stringCount; i += 1) {
          if (offsetsBase + (i + 1) * 4 > offset + chunkSize) break
          const strRelOffset = view.getUint32(offsetsBase + i * 4, true)
          const strAbsOffset = dataBase + strRelOffset
          if (strAbsOffset >= offset + chunkSize) {
            strings.push('')
            continue
          }
          const decoded = isUtf8 ? readUtf8StringFromAxmlPool(bytes, strAbsOffset) : readUtf16StringFromAxmlPool(bytes, view, strAbsOffset)
          strings.push(decoded)
        }
      }

      // RES_XML_START_ELEMENT_TYPE = 0x0102
      if (chunkType === 0x0102 && offset + 36 <= bytes.length) {
        sawStartElement = true
        const elemNameIdx = view.getInt32(offset + 20, true)
        const attrStart = view.getUint16(offset + 24, true)
        const attrSize = view.getUint16(offset + 26, true)
        const attrCount = view.getUint16(offset + 28, true)
        const elemName = strings[elemNameIdx] ?? ''
        const attrBase = offset + chunkHeaderSize + attrStart

        for (let i = 0; i < attrCount; i += 1) {
          const aOff = attrBase + i * attrSize
          if (aOff + 20 > offset + chunkSize) break
          const attrNameIdx = view.getInt32(aOff + 4, true)
          const rawValueIdx = view.getInt32(aOff + 8, true)
          const valueType = bytes[aOff + 15]
          const valueData = view.getInt32(aOff + 16, true)
          const attrName = strings[attrNameIdx] ?? ''

          let attrValue: string | null = null
          if (rawValueIdx >= 0 && rawValueIdx < strings.length) {
            attrValue = strings[rawValueIdx]
          } else if (valueType === 0x03 && valueData >= 0 && valueData < strings.length) {
            attrValue = strings[valueData]
          } else if (valueType === 0x10 || valueType === 0x11) {
            attrValue = String(valueData)
          }

          if (!attrValue) continue

          if (elemName === 'manifest') {
            if (attrName === 'package') packageName = attrValue
            else if (attrName === 'versionName') versionName = attrValue
            else if (attrName === 'versionCode') versionCode = attrValue
          } else if (elemName === 'uses-sdk') {
            if (attrName === 'minSdkVersion') minSdkVersion = attrValue
            else if (attrName === 'targetSdkVersion') targetSdkVersion = attrValue
          } else if (elemName === 'uses-permission' || elemName === 'uses-permission-sdk-23') {
            if (attrName === 'name') permissions.add(attrValue)
          }
        }
      }

      offset += chunkSize
    }

    // Only fall back to scanning string-pool entries when no XML element chunks were present
    if (!sawStartElement) {
      for (const s of strings) {
        if (s.startsWith('android.permission.') || s.startsWith('com.google.android.gms.permission.')) {
          permissions.add(s)
        }
      }
    }

    return {
      strings,
      packageName,
      versionName,
      versionCode,
      minSdkVersion,
      targetSdkVersion,
      permissions: [...permissions].sort((a, b) => a.localeCompare(b)),
    }
  }

  // Protobuf AAB manifest (`aapt.pb.XmlNode`): decode wire-format XML elements and attributes first
  const protoManifest = parseAndroidProtoManifest(bytes)
  if (protoManifest) {
    return protoManifest
  }

  // Fallback for non-standard/truncated binary payloads: scan UTF-8 tokens
  const tokens = extractReadableStrings(bytes)
  const permissions = tokens.filter((token) => token.startsWith('android.permission.') || token.startsWith('com.google.android.gms.permission.')).sort((a, b) => a.localeCompare(b))

  const candidatePkg =
    tokens.find(
      (token) =>
        /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,5}$/.test(token) &&
        !token.startsWith('android.') &&
        !token.startsWith('androidx.') &&
        !token.startsWith('com.android.') &&
        !token.startsWith('com.google.android.') &&
        !token.startsWith('http'),
    ) ?? null

  const candidateVersion = tokens.find((token) => /^\d+\.\d+(\.\d+)?([-+][A-Za-z0-9.]+)?$/.test(token)) ?? null

  return {
    strings: tokens,
    packageName: candidatePkg,
    versionName: candidateVersion,
    versionCode: null,
    minSdkVersion: null,
    targetSdkVersion: null,
    permissions: [...new Set(permissions)],
  }
}

function readProtobufVarint(bytes: Uint8Array, start: number, end: number): { value: number; next: number } | null {
  let result = 0
  let shift = 0
  let offset = start
  while (offset < end && offset - start < 10) {
    const byte = bytes[offset]
    offset += 1
    if (shift <= 49) {
      result += (byte & 0x7f) * 2 ** shift
    }
    if ((byte & 0x80) === 0) return { value: result, next: offset }
    shift += 7
  }
  return null
}

function skipProtobufField(bytes: Uint8Array, wireType: number, start: number, end: number): number | null {
  if (wireType === 0) {
    const v = readProtobufVarint(bytes, start, end)
    return v ? v.next : null
  }
  if (wireType === 1) return start + 8 <= end ? start + 8 : null
  if (wireType === 2) {
    const len = readProtobufVarint(bytes, start, end)
    if (!len || len.next + len.value > end) return null
    return len.next + len.value
  }
  if (wireType === 5) return start + 4 <= end ? start + 4 : null
  return null
}

function decodeProtoSingleString(bytes: Uint8Array, start: number, end: number, decoder: TextDecoder): string | null {
  let offset = start
  while (offset < end) {
    const tag = readProtobufVarint(bytes, offset, end)
    if (!tag) return null
    const fieldNumber = Math.floor(tag.value / 8)
    const wireType = tag.value & 7
    offset = tag.next
    if (fieldNumber === 1 && wireType === 2) {
      const len = readProtobufVarint(bytes, offset, end)
      if (!len || len.next + len.value > end) return null
      return decoder.decode(bytes.subarray(len.next, len.next + len.value))
    }
    const next = skipProtobufField(bytes, wireType, offset, end)
    if (next === null) return null
    offset = next
  }
  return null
}

function decodeProtoCompiledItem(bytes: Uint8Array, start: number, end: number, decoder: TextDecoder): string | null {
  // AOSP aapt2 Resources.proto:
  // Item.str = 2, Item.raw_str = 3, Item.prim = 7
  // Primitive.int_decimal_value = 6 (int32), Primitive.int_hexadecimal_value = 7 (uint32), Primitive.boolean_value = 8
  let offset = start
  while (offset < end) {
    const tag = readProtobufVarint(bytes, offset, end)
    if (!tag) return null
    const fieldNumber = Math.floor(tag.value / 8)
    const wireType = tag.value & 7
    offset = tag.next
    if ((fieldNumber === 2 || fieldNumber === 3) && wireType === 2) {
      const len = readProtobufVarint(bytes, offset, end)
      if (!len || len.next + len.value > end) return null
      const decoded = decodeProtoSingleString(bytes, len.next, len.next + len.value, decoder)
      if (decoded !== null) return decoded
      offset = len.next + len.value
      continue
    }
    if (fieldNumber === 7 && wireType === 2) {
      const len = readProtobufVarint(bytes, offset, end)
      if (!len || len.next + len.value > end) return null
      let pOff = len.next
      const pEnd = len.next + len.value
      while (pOff < pEnd) {
        const pTag = readProtobufVarint(bytes, pOff, pEnd)
        if (!pTag) break
        const pField = Math.floor(pTag.value / 8)
        const pWire = pTag.value & 7
        pOff = pTag.next
        if ((pField === 6 || pField === 7 || pField === 8) && pWire === 0) {
          const val = readProtobufVarint(bytes, pOff, pEnd)
          if (val) {
            if (pField === 6) return String(val.value | 0)
            if (pField === 7) return String(val.value >>> 0)
            return val.value ? 'true' : 'false'
          }
        }
        const nextP = skipProtobufField(bytes, pWire, pOff, pEnd)
        if (nextP === null) break
        pOff = nextP
      }
      offset = pEnd
      continue
    }
    const next = skipProtobufField(bytes, wireType, offset, end)
    if (next === null) return null
    offset = next
  }
  return null
}

function parseProtoXmlAttribute(bytes: Uint8Array, start: number, end: number, decoder: TextDecoder): { name: string; value: string } | null {
  // AOSP aapt2 Resources.proto: XmlAttribute.name = 2, value = 3, resource_id = 5, compiled_item = 6
  let offset = start
  let name = ''
  let value = ''
  let compiledValue: string | null = null

  while (offset < end) {
    const tag = readProtobufVarint(bytes, offset, end)
    if (!tag) return null
    const fieldNumber = Math.floor(tag.value / 8)
    const wireType = tag.value & 7
    offset = tag.next

    if (wireType === 2 && (fieldNumber === 2 || fieldNumber === 3 || fieldNumber === 6)) {
      const len = readProtobufVarint(bytes, offset, end)
      if (!len || len.next + len.value > end) return null
      const sliceStart = len.next
      const sliceEnd = len.next + len.value
      if (fieldNumber === 2) {
        name = decoder.decode(bytes.subarray(sliceStart, sliceEnd))
      } else if (fieldNumber === 3) {
        value = decoder.decode(bytes.subarray(sliceStart, sliceEnd))
      } else if (fieldNumber === 6) {
        compiledValue = decodeProtoCompiledItem(bytes, sliceStart, sliceEnd, decoder)
      }
      offset = sliceEnd
      continue
    }

    const next = skipProtobufField(bytes, wireType, offset, end)
    if (next === null) return null
    offset = next
  }

  return name ? { name, value: value || compiledValue || '' } : null
}

function parseAndroidProtoManifest(bytes: Uint8Array): AndroidManifestInfo | null {
  const decoder = new TextDecoder('utf-8', { fatal: false })
  const strings: string[] = []
  const permissions = new Set<string>()
  let packageName: string | null = null
  let versionName: string | null = null
  let versionCode: string | null = null
  let minSdkVersion: string | null = null
  let targetSdkVersion: string | null = null
  let sawElement = false

  const visitElement = (start: number, end: number, depth: number): boolean => {
    if (depth > 32) return true
    let offset = start
    let elemName = ''
    const attrs: Array<{ name: string; value: string }> = []
    const childNodes: Array<[number, number]> = []

    while (offset < end) {
      const tag = readProtobufVarint(bytes, offset, end)
      if (!tag) return false
      const fieldNumber = Math.floor(tag.value / 8)
      const wireType = tag.value & 7
      offset = tag.next

      if (wireType === 2 && (fieldNumber === 3 || fieldNumber === 4 || fieldNumber === 5)) {
        const len = readProtobufVarint(bytes, offset, end)
        if (!len || len.next + len.value > end) return false
        const sliceStart = len.next
        const sliceEnd = len.next + len.value
        if (fieldNumber === 3) {
          elemName = decoder.decode(bytes.subarray(sliceStart, sliceEnd))
        } else if (fieldNumber === 4) {
          const parsedAttr = parseProtoXmlAttribute(bytes, sliceStart, sliceEnd, decoder)
          if (parsedAttr) attrs.push(parsedAttr)
        } else if (fieldNumber === 5) {
          childNodes.push([sliceStart, sliceEnd])
        }
        offset = sliceEnd
        continue
      }

      const next = skipProtobufField(bytes, wireType, offset, end)
      if (next === null) return false
      offset = next
    }

    if (elemName) {
      sawElement = true
      strings.push(elemName)
      for (const attr of attrs) {
        if (attr.value) strings.push(attr.value)
        if (elemName === 'manifest') {
          if (attr.name === 'package') packageName = attr.value
          else if (attr.name === 'versionName') versionName = attr.value
          else if (attr.name === 'versionCode') versionCode = attr.value
        } else if (elemName === 'uses-sdk') {
          if (attr.name === 'minSdkVersion') minSdkVersion = attr.value
          else if (attr.name === 'targetSdkVersion') targetSdkVersion = attr.value
        } else if (elemName === 'uses-permission' || elemName === 'uses-permission-sdk-23') {
          if (attr.name === 'name' && attr.value) permissions.add(attr.value)
        }
      }
    }

    for (const [cStart, cEnd] of childNodes) {
      if (!visitNode(cStart, cEnd, depth + 1)) return false
    }
    return true
  }

  const visitNode = (start: number, end: number, depth: number): boolean => {
    let offset = start
    while (offset < end) {
      const tag = readProtobufVarint(bytes, offset, end)
      if (!tag) return false
      const fieldNumber = Math.floor(tag.value / 8)
      const wireType = tag.value & 7
      offset = tag.next

      if (fieldNumber === 1 && wireType === 2) {
        const len = readProtobufVarint(bytes, offset, end)
        if (!len || len.next + len.value > end) return false
        if (!visitElement(len.next, len.next + len.value, depth)) return false
        offset = len.next + len.value
        continue
      }

      const next = skipProtobufField(bytes, wireType, offset, end)
      if (next === null) return false
      offset = next
    }
    return true
  }

  if (!visitNode(0, bytes.length, 0) || !sawElement) return null

  return {
    strings,
    packageName,
    versionName,
    versionCode,
    minSdkVersion,
    targetSdkVersion,
    permissions: [...permissions].sort((a, b) => a.localeCompare(b)),
  }
}

/**
 * Inspects an ELF64 shared library (`.so`) to check Android 16KB page-size alignment.
 * Every `PT_LOAD` program header must have `p_align >= 16384` (`0x4000`).
 */
export function inspectElf16KbAlignment(bytes: Uint8Array): Elf16KbResult {
  if (bytes.length < 64) {
    return { isElf64: false, minLoadAlign: 0, aligned16Kb: false }
  }

  // ELF magic: 0x7f 'E' 'L' 'F'
  if (bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
    return { isElf64: false, minLoadAlign: 0, aligned16Kb: false }
  }

  // EI_CLASS: 2 = ELFCLASS64
  const elfClass = bytes[4]
  if (elfClass !== 2) {
    return { isElf64: false, minLoadAlign: 0, aligned16Kb: false }
  }

  // EI_DATA: 1 = little endian, 2 = big endian
  const dataEncoding = bytes[5]
  if (dataEncoding !== 1 && dataEncoding !== 2) {
    return { isElf64: false, minLoadAlign: 0, aligned16Kb: false }
  }
  const littleEndian = dataEncoding === 1
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  const ePhoff = Number(readBigUint64(view, 32, littleEndian))
  const ePhentsize = view.getUint16(54, littleEndian)
  const ePhnum = view.getUint16(56, littleEndian)

  if (ePhentsize < 56 || ePhnum === 0 || ePhoff + ePhentsize * ePhnum > bytes.length) {
    return { isElf64: true, minLoadAlign: 0, aligned16Kb: false }
  }

  let minLoadAlign = Number.POSITIVE_INFINITY
  let loadCount = 0

  for (let i = 0; i < ePhnum; i += 1) {
    const phOffset = ePhoff + i * ePhentsize
    const pType = view.getUint32(phOffset, littleEndian)
    if (pType !== PT_LOAD) continue
    loadCount += 1
    const pAlign = Number(readBigUint64(view, phOffset + 48, littleEndian))
    if (pAlign < minLoadAlign) {
      minLoadAlign = pAlign
    }
  }

  if (loadCount === 0 || !Number.isFinite(minLoadAlign)) {
    return { isElf64: true, minLoadAlign: 0, aligned16Kb: false }
  }

  return {
    isElf64: true,
    minLoadAlign,
    aligned16Kb: minLoadAlign >= ELF_16KB_ALIGNMENT,
  }
}

function detectFormat(fileName: string, entries: ZipEntryInfo[]): MobilePackageFormat {
  const names = entries.map((e) => e.name)
  if (names.some((name) => /^Payload\/[^/]+\.app\/Info\.plist$/i.test(name)) || names.some((name) => name.startsWith('Payload/'))) {
    return 'ipa'
  }
  if (names.includes('BundleConfig.pb') || names.includes('base/manifest/AndroidManifest.xml')) {
    return 'aab'
  }
  if (names.includes('AndroidManifest.xml') || names.some((name) => /^classes\d*\.dex$/.test(name))) {
    return 'apk'
  }
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.ipa')) return 'ipa'
  if (lower.endsWith('.aab')) return 'aab'
  if (lower.endsWith('.apk')) return 'apk'
  return 'unknown'
}

function detectFrameworksAndPlugins(entries: ZipEntryInfo[], textCorpus: string[]): { frameworks: string[]; capgoPlugins: string[] } {
  const frameworks = new Set<string>()
  const capgoPlugins = new Set<string>()
  const names = entries.map((e) => e.name)
  const joinedNames = names.join('\n')
  const joinedCorpus = `${joinedNames}\n${textCorpus.join('\n')}`

  if (
    names.some((n) => n.includes('capacitor.config.json') || n.includes('capacitor.plugins.json') || n.includes('Capacitor.framework')) ||
    joinedCorpus.includes('com.getcapacitor') ||
    joinedCorpus.includes('@capacitor/')
  ) {
    frameworks.add('Capacitor')
  }
  if (names.some((n) => n.includes('cordova.js') || n.includes('cordova_plugins.js')) || joinedCorpus.includes('org.apache.cordova')) {
    frameworks.add('Cordova')
  }
  if (names.some((n) => n.includes('libflutter.so') || n.includes('Flutter.framework') || n.includes('flutter_assets/'))) {
    frameworks.add('Flutter')
  }
  if (names.some((n) => n.includes('libreactnative') || n.includes('index.android.bundle') || n.includes('main.jsbundle')) || joinedCorpus.includes('com.facebook.react')) {
    frameworks.add('React Native')
  }
  if (names.some((n) => n.includes('EXConstants') || n.includes('expo-modules')) || joinedCorpus.includes('expo.modules')) {
    frameworks.add('Expo')
  }
  if (joinedCorpus.includes('@ionic/') || names.some((n) => n.toLowerCase().includes('ionic'))) {
    frameworks.add('Ionic')
  }
  if (names.some((n) => n.includes('libunity.so') || n.includes('UnityFramework'))) {
    frameworks.add('Unity')
  }
  if (names.some((n) => n.includes('GoogleService-Info.plist') || n.includes('firebase')) || joinedCorpus.includes('com.google.firebase')) {
    frameworks.add('Firebase')
  }

  const capgoMatches = joinedCorpus.match(/@capgo\/[a-z0-9-]+/gi) ?? []
  for (const match of capgoMatches) {
    capgoPlugins.add(match.toLowerCase())
  }
  const capgoPathMatches = joinedNames.match(/ee\.forgr\.[a-z0-9_.-]+/gi) ?? []
  for (const match of capgoPathMatches) {
    capgoPlugins.add(match.toLowerCase())
  }

  return {
    frameworks: [...frameworks].sort((a, b) => a.localeCompare(b)),
    capgoPlugins: [...capgoPlugins].sort((a, b) => a.localeCompare(b)),
  }
}

/**
 * Analyzes an `.ipa`, `.apk`, or `.aab` package entirely in-memory / in the browser.
 */
export async function analyzeMobilePackage(fileName: string, bytes: Uint8Array): Promise<MobilePackageAnalysis> {
  const entries = listZipEntries(bytes)
  const fileEntries = entries.filter((entry) => !entry.name.endsWith('/'))
  const format = detectFormat(fileName, fileEntries)
  const totalBytes = bytes.byteLength
  const uncompressedBytes = fileEntries.reduce((sum, entry) => sum + entry.uncompressedSize, 0)

  let bundleId: string | null = null
  let appName: string | null = null
  let version: string | null = null
  let buildNumber: string | null = null
  let minOsVersion: string | null = null
  let targetSdkVersion: string | null = null
  const permissions: PackagePermission[] = []
  const textCorpus: string[] = []
  const warnings: string[] = []

  // Extract Capacitor config / plugins metadata if present
  const capacitorMetaEntries = fileEntries.filter((entry) => /(^|\/)(capacitor\.config\.json|capacitor\.plugins\.json)$/i.test(entry.name))
  for (const metaEntry of capacitorMetaEntries) {
    try {
      const contentBytes = await extractZipEntry(bytes, metaEntry)
      textCorpus.push(new TextDecoder('utf-8', { fatal: false }).decode(contentBytes))
    } catch {
      // Ignore unreadable optional metadata
    }
  }

  if (format === 'ipa') {
    const infoPlistEntry = fileEntries.find((entry) => /^Payload\/[^/]+\.app\/Info\.plist$/i.test(entry.name))
    if (infoPlistEntry) {
      try {
        const plistBytes = await extractZipEntry(bytes, infoPlistEntry)
        const plist = parseBinaryPlist(plistBytes)
        bundleId = typeof plist.CFBundleIdentifier === 'string' ? plist.CFBundleIdentifier : null
        appName = (typeof plist.CFBundleDisplayName === 'string' && plist.CFBundleDisplayName) || (typeof plist.CFBundleName === 'string' && plist.CFBundleName) || null
        version = typeof plist.CFBundleShortVersionString === 'string' ? plist.CFBundleShortVersionString : null
        buildNumber = typeof plist.CFBundleVersion === 'string' || typeof plist.CFBundleVersion === 'number' ? String(plist.CFBundleVersion) : null
        minOsVersion = typeof plist.MinimumOSVersion === 'string' ? `iOS ${plist.MinimumOSVersion}` : null

        for (const [key, val] of Object.entries(plist)) {
          if (/^(NS[A-Za-z]+UsageDescription|NFCReaderUsageDescription)$/.test(key) && typeof val === 'string') {
            permissions.push({ key, description: val })
          }
        }
        permissions.sort((a, b) => a.key.localeCompare(b.key))
      } catch (err) {
        warnings.push(`Could not fully decode Info.plist: ${err instanceof Error ? err.message : 'unknown error'}`)
      }
    } else {
      warnings.push('No Payload/*.app/Info.plist found inside this IPA archive.')
    }
  } else if (format === 'apk' || format === 'aab') {
    const manifestEntry = fileEntries.find((entry) => entry.name === 'AndroidManifest.xml' || entry.name === 'base/manifest/AndroidManifest.xml')
    if (manifestEntry) {
      try {
        const manifestBytes = await extractZipEntry(bytes, manifestEntry)
        const manifest = parseAndroidBinaryXmlStrings(manifestBytes)
        bundleId = manifest.packageName
        version = manifest.versionName
        buildNumber = manifest.versionCode
        minOsVersion = manifest.minSdkVersion ? `API ${manifest.minSdkVersion}` : null
        targetSdkVersion = manifest.targetSdkVersion ? `API ${manifest.targetSdkVersion}` : null
        for (const perm of manifest.permissions) {
          permissions.push({ key: perm })
        }
        textCorpus.push(...manifest.strings)
      } catch (err) {
        warnings.push(`Could not fully decode AndroidManifest.xml: ${err instanceof Error ? err.message : 'unknown error'}`)
      }
    } else {
      warnings.push('No AndroidManifest.xml found in this Android package.')
    }
  } else {
    warnings.push('Could not determine whether this ZIP archive is an IPA, APK, or AAB package.')
  }

  // Android 16KB ELF alignment audit across 64-bit native libraries
  const isAndroid = format === 'apk' || format === 'aab'
  const elfLibraries: ElfLibraryAuditEntry[] = []

  if (isAndroid) {
    const soEntries = fileEntries.filter((entry) => /(^|\/)lib\/(arm64-v8a|x86_64)\/[^/]+\.so$/i.test(entry.name))
    for (const soEntry of soEntries) {
      const abiMatch = soEntry.name.match(/lib\/(arm64-v8a|x86_64)\//i)
      const abi = abiMatch ? abiMatch[1] : 'unknown'
      try {
        const soBytes = await extractZipEntry(bytes, soEntry)
        const elfResult = inspectElf16KbAlignment(soBytes)
        elfLibraries.push({
          path: soEntry.name,
          abi,
          size: soEntry.uncompressedSize || soBytes.byteLength,
          isElf64: elfResult.isElf64,
          minLoadAlign: elfResult.minLoadAlign,
          aligned16Kb: elfResult.aligned16Kb,
        })
      } catch {
        elfLibraries.push({
          path: soEntry.name,
          abi,
          size: soEntry.uncompressedSize,
          isElf64: false,
          minLoadAlign: 0,
          aligned16Kb: false,
        })
      }
    }
  }

  elfLibraries.sort((a, b) => Number(a.aligned16Kb) - Number(b.aligned16Kb) || b.size - a.size)

  const passedCount = elfLibraries.filter((lib) => lib.aligned16Kb).length
  const failedCount = elfLibraries.length - passedCount
  const elf16KbAudit: Elf16KbAudit = {
    applicable: isAndroid,
    checkedCount: elfLibraries.length,
    passedCount,
    failedCount,
    allCompliant: isAndroid ? failedCount === 0 : true,
    libraries: elfLibraries,
  }

  if (isAndroid && failedCount > 0) {
    warnings.push(
      `${failedCount} native 64-bit shared ${failedCount === 1 ? 'library fails' : 'libraries fail'} Android 16KB ELF PT_LOAD alignment and may be rejected by Google Play.`,
    )
  }

  const { frameworks, capgoPlugins } = detectFrameworksAndPlugins(fileEntries, textCorpus)

  const denominator = uncompressedBytes > 0 ? uncompressedBytes : totalBytes || 1
  const largestFiles: PackageLargestFile[] = [...fileEntries]
    .sort((a, b) => b.uncompressedSize - a.uncompressedSize)
    .slice(0, 15)
    .map((entry) => ({
      name: entry.name,
      compressedSize: entry.compressedSize,
      uncompressedSize: entry.uncompressedSize,
      percentOfTotal: Math.round((entry.uncompressedSize / denominator) * 1000) / 10,
    }))

  return {
    format,
    fileName,
    totalBytes,
    uncompressedBytes,
    fileCount: fileEntries.length,
    bundleId,
    appName,
    version,
    buildNumber,
    minOsVersion,
    targetSdkVersion,
    permissions,
    frameworks,
    capgoPlugins,
    elf16KbAudit,
    largestFiles,
    warnings,
  }
}
