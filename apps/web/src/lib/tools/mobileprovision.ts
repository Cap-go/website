// Browser- and Bun-compatible iOS .mobileprovision parser & certificate matcher.
// Uses node-forge lazily via ./p12 so the crypto bundle only loads when needed.

import { getForge } from './p12'

export class MobileProvisionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MobileProvisionError'
  }
}

export type ProvisioningProfileType = 'Development' | 'Ad Hoc' | 'App Store' | 'Enterprise'

export interface ProvisioningCertificateInfo {
  commonName: string
  organization: string
  teamId: string
  serialNumber: string
  validFrom: Date
  expiresAt: Date
  expired: boolean
  sha1: string
  sha256: string
}

export interface MobileProvisionProfile {
  name: string
  uuid: string
  teamName: string
  teamIdentifiers: string[]
  teamId: string
  appIdName: string
  applicationIdentifierPrefix: string[]
  creationDate: Date | null
  expirationDate: Date | null
  expired: boolean
  daysRemaining: number | null
  platforms: string[]
  provisionsAllDevices: boolean
  provisionedDevices: string[]
  profileType: ProvisioningProfileType
  entitlements: Record<string, unknown>
  applicationIdentifier: string
  bundleId: string
  apsEnvironment: string
  getTaskAllow: boolean
  associatedDomains: string[]
  appGroups: string[]
  keychainAccessGroups: string[]
  developerCertificates: ProvisioningCertificateInfo[]
  rawPlistXml: string
}

export interface CertificateMatchResult {
  matched: boolean
  certificateCommonName: string
  certificateSha256: string
  reason: string
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
}

interface XmlToken {
  type: 'open' | 'close' | 'self' | 'text'
  tag?: string
  value?: string
}

function tokenizeXml(xml: string): XmlToken[] {
  const cleaned = xml
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  const tokens: XmlToken[] = []
  const regex = /<(\/?)([A-Za-z0-9:_-]+)(?:\s[^<>]*?)?(\/?)>|([^<]+)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(cleaned)) !== null) {
    if (match[4] !== undefined) {
      tokens.push({ type: 'text', value: match[4] })
    } else if (match[1] === '/') {
      tokens.push({ type: 'close', tag: match[2] })
    } else if (match[3] === '/') {
      tokens.push({ type: 'self', tag: match[2] })
    } else {
      tokens.push({ type: 'open', tag: match[2] })
    }
  }
  return tokens
}

function parsePlistXmlValue(tokens: XmlToken[], state: { index: number }): unknown {
  while (state.index < tokens.length) {
    const token = tokens[state.index]
    if (token.type === 'text' && !(token.value ?? '').trim()) {
      state.index += 1
      continue
    }
    break
  }

  if (state.index >= tokens.length) return undefined

  const token = tokens[state.index]
  state.index += 1

  if (token.type === 'self') {
    if (token.tag === 'true') return true
    if (token.tag === 'false') return false
    if (token.tag === 'string') return ''
    if (token.tag === 'array') return []
    if (token.tag === 'dict') return {}
    if (token.tag === 'data') return ''
    return null
  }

  if (token.type !== 'open') return undefined

  const tag = token.tag

  if (tag === 'plist') {
    const inner = parsePlistXmlValue(tokens, state)
    while (state.index < tokens.length) {
      const next = tokens[state.index]
      state.index += 1
      if (next.type === 'close' && next.tag === 'plist') break
    }
    return inner
  }

  if (tag === 'dict') {
    const dict: Record<string, unknown> = {}
    while (state.index < tokens.length) {
      while (state.index < tokens.length && tokens[state.index].type === 'text' && !(tokens[state.index].value ?? '').trim()) {
        state.index += 1
      }
      if (state.index >= tokens.length) break
      const next = tokens[state.index]
      if (next.type === 'close' && next.tag === 'dict') {
        state.index += 1
        break
      }
      if (next.type === 'open' && next.tag === 'key') {
        state.index += 1
        let keyText = ''
        while (state.index < tokens.length) {
          const cur = tokens[state.index]
          state.index += 1
          if (cur.type === 'close' && cur.tag === 'key') break
          if (cur.type === 'text' && cur.value) keyText += cur.value
        }
        const key = decodeXmlEntities(keyText)
        dict[key] = parsePlistXmlValue(tokens, state)
      } else {
        state.index += 1
      }
    }
    return dict
  }

  if (tag === 'array') {
    const items: unknown[] = []
    while (state.index < tokens.length) {
      while (state.index < tokens.length && tokens[state.index].type === 'text' && !(tokens[state.index].value ?? '').trim()) {
        state.index += 1
      }
      if (state.index >= tokens.length) break
      const next = tokens[state.index]
      if (next.type === 'close' && next.tag === 'array') {
        state.index += 1
        break
      }
      items.push(parsePlistXmlValue(tokens, state))
    }
    return items
  }

  // Leaf node: collect inner text until closing tag
  let text = ''
  while (state.index < tokens.length) {
    const cur = tokens[state.index]
    state.index += 1
    if (cur.type === 'close' && cur.tag === tag) break
    if (cur.type === 'text' && cur.value) text += cur.value
  }

  const decoded = decodeXmlEntities(text)
  if (tag === 'string') return decoded
  if (tag === 'integer') return Number.parseInt(decoded.trim(), 10)
  if (tag === 'real') return Number.parseFloat(decoded.trim())
  if (tag === 'date') {
    const parsed = new Date(decoded.trim())
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  if (tag === 'data') return decoded.replace(/\s+/g, '')
  if (tag === 'true') return true
  if (tag === 'false') return false
  return decoded
}

export function parsePlistXml(xml: string): unknown {
  const tokens = tokenizeXml(xml)
  return parsePlistXmlValue(tokens, { index: 0 })
}

export function extractPlistXmlFromMobileProvision(bytes: Uint8Array): string {
  const text = new TextDecoder('latin1').decode(bytes)
  const xmlDeclStart = text.indexOf('<?xml')
  const plistStart = text.indexOf('<plist')
  const plistEnd = text.indexOf('</plist>')

  if (plistStart === -1 || plistEnd === -1 || plistEnd < plistStart) {
    throw new MobileProvisionError('No XML plist found in this file. Make sure you selected a valid Apple .mobileprovision file.')
  }

  const start = xmlDeclStart !== -1 && xmlDeclStart < plistStart && plistStart - xmlDeclStart < 256 ? xmlDeclStart : plistStart
  const slice = bytes.subarray(start, plistEnd + '</plist>'.length)
  return new TextDecoder('utf-8', { fatal: false }).decode(slice)
}

function bytesToBinaryString(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return binary
}

function formatColonHex(hex: string): string {
  return (
    hex
      .toUpperCase()
      .replace(/[^0-9A-F]/g, '')
      .match(/.{1,2}/g)
      ?.join(':') ?? ''
  )
}

function getSubjectField(certificate: any, shortName: string): string {
  const field = certificate?.subject?.getField?.(shortName)
  return field?.value ? String(field.value) : ''
}

function describeForgeCertificate(forge: any, cert: any): ProvisioningCertificateInfo {
  const derBytes: string = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  const sha1 = formatColonHex(forge.md.sha1.create().update(derBytes).digest().toHex())
  const sha256 = formatColonHex(forge.md.sha256.create().update(derBytes).digest().toHex())
  const validFrom: Date = cert.validity.notBefore
  const expiresAt: Date = cert.validity.notAfter

  return {
    commonName: getSubjectField(cert, 'CN') || 'Apple Certificate',
    organization: getSubjectField(cert, 'O'),
    teamId: getSubjectField(cert, 'OU'),
    serialNumber: String(cert.serialNumber ?? '').toUpperCase(),
    validFrom,
    expiresAt,
    expired: expiresAt.getTime() < Date.now(),
    sha1,
    sha256,
  }
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === 'string') {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  return null
}

function stripTeamPrefix(applicationIdentifier: string, prefixes: string[]): string {
  if (!applicationIdentifier) return ''
  for (const prefix of prefixes) {
    if (prefix && applicationIdentifier.startsWith(`${prefix}.`)) {
      return applicationIdentifier.slice(prefix.length + 1)
    }
  }
  const firstDot = applicationIdentifier.indexOf('.')
  if (firstDot > 0) {
    return applicationIdentifier.slice(firstDot + 1)
  }
  return applicationIdentifier
}

function detectProfileType(provisionsAllDevices: boolean, getTaskAllow: boolean, provisionedDevices: string[]): ProvisioningProfileType {
  if (provisionsAllDevices) return 'Enterprise'
  if (getTaskAllow) return 'Development'
  if (provisionedDevices.length > 0) return 'Ad Hoc'
  return 'App Store'
}

export async function parseMobileProvision(bytes: Uint8Array): Promise<MobileProvisionProfile> {
  if (!bytes || bytes.length === 0) {
    throw new MobileProvisionError('The uploaded file is empty.')
  }

  const rawPlistXml = extractPlistXmlFromMobileProvision(bytes)
  const parsed = parsePlistXml(rawPlistXml)

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new MobileProvisionError('The embedded plist in this .mobileprovision file could not be parsed.')
  }

  const dict = parsed as Record<string, unknown>
  const name = typeof dict.Name === 'string' ? dict.Name : ''
  const uuid = typeof dict.UUID === 'string' ? dict.UUID : ''
  const teamName = typeof dict.TeamName === 'string' ? dict.TeamName : ''
  const teamIdentifiers = toStringArray(dict.TeamIdentifier)
  const teamId = teamIdentifiers[0] ?? ''
  const appIdName = typeof dict.AppIDName === 'string' ? dict.AppIDName : ''
  const applicationIdentifierPrefix = toStringArray(dict.ApplicationIdentifierPrefix)
  const creationDate = toDateOrNull(dict.CreationDate)
  const expirationDate = toDateOrNull(dict.ExpirationDate)
  const now = Date.now()
  const expired = expirationDate ? expirationDate.getTime() < now : false
  const daysRemaining = expirationDate ? Math.floor((expirationDate.getTime() - now) / (1000 * 60 * 60 * 24)) : null
  const platforms = toStringArray(dict.Platform)
  const provisionsAllDevices = dict.ProvisionsAllDevices === true
  const provisionedDevices = toStringArray(dict.ProvisionedDevices)

  const entitlements = dict.Entitlements && typeof dict.Entitlements === 'object' && !Array.isArray(dict.Entitlements) ? (dict.Entitlements as Record<string, unknown>) : {}

  const applicationIdentifier =
    typeof entitlements['application-identifier'] === 'string'
      ? entitlements['application-identifier']
      : typeof entitlements['com.apple.application-identifier'] === 'string'
        ? entitlements['com.apple.application-identifier']
        : ''

  const bundleId = stripTeamPrefix(applicationIdentifier, [...applicationIdentifierPrefix, ...teamIdentifiers])
  const apsEnvironment = typeof entitlements['aps-environment'] === 'string' ? entitlements['aps-environment'] : ''
  const getTaskAllow = entitlements['get-task-allow'] === true
  const associatedDomains = toStringArray(entitlements['com.apple.developer.associated-domains'])
  const appGroups = toStringArray(entitlements['com.apple.security.application-groups'])
  const keychainAccessGroups = toStringArray(entitlements['keychain-access-groups'])

  const profileType = detectProfileType(provisionsAllDevices, getTaskAllow, provisionedDevices)

  const rawCerts = toStringArray(dict.DeveloperCertificates)
  const developerCertificates: ProvisioningCertificateInfo[] = []
  if (rawCerts.length > 0) {
    const forge = await getForge()
    for (const base64Der of rawCerts) {
      try {
        const derBinary = forge.util.decode64(base64Der)
        const asn1 = forge.asn1.fromDer(forge.util.createBuffer(derBinary))
        const cert = forge.pki.certificateFromAsn1(asn1)
        developerCertificates.push(describeForgeCertificate(forge, cert))
      } catch {
        // Fallback: compute fingerprints directly from decoded DER bytes if non-RSA cert
        const derBinary = forge.util.decode64(base64Der)
        const sha1 = formatColonHex(forge.md.sha1.create().update(derBinary).digest().toHex())
        const sha256 = formatColonHex(forge.md.sha256.create().update(derBinary).digest().toHex())
        developerCertificates.push({
          commonName: 'Developer Certificate',
          organization: '',
          teamId,
          serialNumber: '',
          validFrom: new Date(0),
          expiresAt: new Date(0),
          expired: false,
          sha1,
          sha256,
        })
      }
    }
  }

  return {
    name,
    uuid,
    teamName,
    teamIdentifiers,
    teamId,
    appIdName,
    applicationIdentifierPrefix,
    creationDate,
    expirationDate,
    expired,
    daysRemaining,
    platforms,
    provisionsAllDevices,
    provisionedDevices,
    profileType,
    entitlements,
    applicationIdentifier,
    bundleId,
    apsEnvironment,
    getTaskAllow,
    associatedDomains,
    appGroups,
    keychainAccessGroups,
    developerCertificates,
    rawPlistXml,
  }
}

function extractCertificatesFromUploadedBytes(forge: any, certBytes: Uint8Array, p12Password?: string): ProvisioningCertificateInfo[] {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(certBytes)

  // 1. Try PEM X.509
  if (text.includes('-----BEGIN CERTIFICATE-----')) {
    const cert = forge.pki.certificateFromPem(text)
    return [describeForgeCertificate(forge, cert)]
  }

  const binary = bytesToBinaryString(certBytes)
  const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary))

  // 2. Try DER X.509 (.cer)
  try {
    const cert = forge.pki.certificateFromAsn1(asn1)
    return [describeForgeCertificate(forge, cert)]
  } catch {
    // Fall through to PKCS#12 (.p12 / .pfx)
  }

  // 3. Try PKCS#12 (.p12 / .pfx)
  try {
    const p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, p12Password ?? '')
    const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
    const certs = certBags
      .map((bag: any) => bag?.cert)
      .filter(Boolean)
      .map((cert: any) => describeForgeCertificate(forge, cert))

    if (certs.length === 0) {
      throw new MobileProvisionError('The .p12 file did not contain any X.509 certificates.')
    }
    return certs
  } catch (error) {
    if (error instanceof MobileProvisionError) throw error
    throw new MobileProvisionError('Could not read the certificate file. Upload a .cer, .pem, or .p12 file (with its password if encrypted).')
  }
}

export async function matchCertificateWithProfile(profile: MobileProvisionProfile, certBytes: Uint8Array, p12Password?: string): Promise<CertificateMatchResult> {
  if (!certBytes || certBytes.length === 0) {
    throw new MobileProvisionError('Select a .cer, .pem, or .p12 certificate file to verify against the profile.')
  }

  const forge = await getForge()
  const uploadedCerts = extractCertificatesFromUploadedBytes(forge, certBytes, p12Password)
  const profileSha256Set = new Set(profile.developerCertificates.map((cert) => cert.sha256.toUpperCase()))

  for (const cert of uploadedCerts) {
    if (profileSha256Set.has(cert.sha256.toUpperCase())) {
      return {
        matched: true,
        certificateCommonName: cert.commonName,
        certificateSha256: cert.sha256,
        reason: `Certificate "${cert.commonName}" matches a DeveloperCertificates entry embedded in this provisioning profile.`,
      }
    }
  }

  const primary = uploadedCerts[0]
  return {
    matched: false,
    certificateCommonName: primary.commonName,
    certificateSha256: primary.sha256,
    reason: `Certificate "${primary.commonName}" (SHA-256 ${primary.sha256.slice(0, 23)}...) is not listed in this profile's ${profile.developerCertificates.length} embedded signing certificate(s).`,
  }
}
