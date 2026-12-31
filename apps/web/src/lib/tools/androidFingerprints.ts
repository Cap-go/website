// Browser- and Bun-compatible Android signing fingerprint extractor.
// Extracts SHA-1, SHA-256, and Facebook Base64 Key Hash from .cer/.pem/.der, .p12/.pfx, and .apk/.aab files.

import { getForge } from './p12'
import { extractZipEntry, listZipEntries } from './zip'

export class AndroidFingerprintError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AndroidFingerprintError'
  }
}

export interface AndroidCertificateFingerprint {
  alias?: string
  subject: string
  issuer: string
  serialNumber: string
  validFrom: Date
  expiresAt: Date
  expired: boolean
  sha1: string
  sha256: string
  facebookKeyHash: string
  source?: string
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

function formatDistinguishedName(attrs: any[] | undefined): string {
  if (!Array.isArray(attrs) || attrs.length === 0) return ''
  return attrs
    .map((attr) => {
      const key = attr.shortName || attr.name || attr.type || ''
      const value = attr.value ? String(attr.value) : ''
      return key && value ? `${key}=${value}` : value
    })
    .filter(Boolean)
    .join(', ')
}

function computeDigestsFromDerBinary(forge: any, derBinary: string): { sha1: string; sha256: string; facebookKeyHash: string } {
  const sha1Digest = forge.md.sha1.create().update(derBinary).digest()
  const sha1Hex = sha1Digest.toHex()
  const sha1RawBytes = sha1Digest.getBytes()
  const facebookKeyHash: string = forge.util.encode64(sha1RawBytes)

  const sha256Hex = forge.md.sha256.create().update(derBinary).digest().toHex()

  return {
    sha1: formatColonHex(sha1Hex),
    sha256: formatColonHex(sha256Hex),
    facebookKeyHash,
  }
}

function buildFingerprintFromForgeCert(forge: any, cert: any, extra: { alias?: string; source?: string } = {}): AndroidCertificateFingerprint {
  const derBinary: string = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  const { sha1, sha256, facebookKeyHash } = computeDigestsFromDerBinary(forge, derBinary)
  const validFrom: Date = cert.validity.notBefore
  const expiresAt: Date = cert.validity.notAfter

  return {
    ...(extra.alias ? { alias: extra.alias } : {}),
    ...(extra.source ? { source: extra.source } : {}),
    subject: formatDistinguishedName(cert.subject?.attributes) || 'Android Signing Certificate',
    issuer: formatDistinguishedName(cert.issuer?.attributes) || '',
    serialNumber: String(cert.serialNumber ?? '').toUpperCase(),
    validFrom,
    expiresAt,
    expired: expiresAt.getTime() < Date.now(),
    sha1,
    sha256,
    facebookKeyHash,
  }
}

function buildFingerprintFromDerBytes(forge: any, derBytes: Uint8Array, extra: { alias?: string; source?: string } = {}): AndroidCertificateFingerprint {
  const derBinary = bytesToBinaryString(derBytes)
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(derBinary))
    const cert = forge.pki.certificateFromAsn1(asn1)
    return buildFingerprintFromForgeCert(forge, cert, extra)
  } catch {
    // Fallback for ECDSA/DSA X.509 certificates where node-forge certificateFromAsn1 cannot parse the public key OID
    const { sha1, sha256, facebookKeyHash } = computeDigestsFromDerBinary(forge, derBinary)
    return {
      ...(extra.alias ? { alias: extra.alias } : {}),
      ...(extra.source ? { source: extra.source } : {}),
      subject: extra.source ? `X.509 Certificate (${extra.source})` : 'X.509 Certificate',
      issuer: '',
      serialNumber: '',
      validFrom: new Date(0),
      expiresAt: new Date(0),
      expired: false,
      sha1,
      sha256,
      facebookKeyHash,
    }
  }
}

function isX509CertificateDer(forge: any, bytes: Uint8Array): boolean {
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(bytesToBinaryString(bytes)))
    if (!asn1 || asn1.tagClass !== forge.asn1.Class.UNIVERSAL || asn1.type !== forge.asn1.Type.SEQUENCE || !Array.isArray(asn1.value) || asn1.value.length !== 3) {
      return false
    }
    const [tbsCert, sigAlg, sigVal] = asn1.value
    return tbsCert?.type === forge.asn1.Type.SEQUENCE && sigAlg?.type === forge.asn1.Type.SEQUENCE && sigVal?.type === forge.asn1.Type.BITSTRING
  } catch {
    return false
  }
}

export async function extractFingerprintsFromCertificate(bytes: Uint8Array): Promise<AndroidCertificateFingerprint> {
  if (!bytes || bytes.length === 0) {
    throw new AndroidFingerprintError('The certificate file is empty.')
  }

  const forge = await getForge()
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)

  if (text.includes('-----BEGIN CERTIFICATE-----')) {
    try {
      const cert = forge.pki.certificateFromPem(text)
      return buildFingerprintFromForgeCert(forge, cert, { source: 'PEM certificate' })
    } catch {
      // Fallback: decode PEM base64 directly if non-RSA certificate
      const match = text.match(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/)
      if (match) {
        const rawBinary = forge.util.decode64(match[1].replace(/\s+/g, ''))
        const rawBytes = new Uint8Array(rawBinary.length)
        for (let i = 0; i < rawBinary.length; i += 1) rawBytes[i] = rawBinary.charCodeAt(i)
        if (isX509CertificateDer(forge, rawBytes)) {
          return buildFingerprintFromDerBytes(forge, rawBytes, { source: 'PEM certificate' })
        }
      }
      throw new AndroidFingerprintError('Could not parse this PEM certificate file.')
    }
  }

  try {
    const binary = bytesToBinaryString(bytes)
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary))
    const cert = forge.pki.certificateFromAsn1(asn1)
    return buildFingerprintFromForgeCert(forge, cert, { source: 'DER certificate' })
  } catch {
    // Allow non-RSA (e.g. ECDSA/Ed25519) X.509 DER certificates, while rejecting PKCS#12 archives or other ASN.1 objects
    if (isX509CertificateDer(forge, bytes)) {
      return buildFingerprintFromDerBytes(forge, bytes, { source: 'DER certificate' })
    }
    throw new AndroidFingerprintError('Could not read this certificate. Provide a DER (.cer/.der) or PEM (.pem/.crt) X.509 certificate.')
  }
}

export async function extractFingerprintsFromP12(bytes: Uint8Array, password: string): Promise<AndroidCertificateFingerprint[]> {
  if (!bytes || bytes.length === 0) {
    throw new AndroidFingerprintError('The keystore file is empty.')
  }

  const forge = await getForge()
  let p12: any
  try {
    const binary = bytesToBinaryString(bytes)
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary))
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password)
  } catch {
    throw new AndroidFingerprintError('Could not unlock this .p12/.pfx keystore. Verify the password and confirm the file is PKCS#12 format (not legacy JKS).')
  }

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  const results: AndroidCertificateFingerprint[] = []

  for (const bag of certBags) {
    if (!bag?.cert) continue
    const friendlyName = bag.attributes?.friendlyName?.[0]
    const cn = bag.cert.subject?.getField?.('CN')?.value
    const alias = typeof friendlyName === 'string' && friendlyName ? friendlyName : typeof cn === 'string' && cn ? cn : 'release'
    results.push(buildFingerprintFromForgeCert(forge, bag.cert, { alias, source: 'PKCS#12 keystore' }))
  }

  if (results.length === 0) {
    throw new AndroidFingerprintError('No X.509 certificates were found inside this PKCS#12 keystore.')
  }

  return results
}

function extractCertDerNodesFromPkcs7SignedData(forge: any, asn1: any): Uint8Array[] {
  // ContentInfo ::= SEQUENCE { contentType OID, content [0] EXPLICIT SignedData }
  // SignedData  ::= SEQUENCE { version, digestAlgorithms, encapContentInfo, certificates [0] IMPLICIT SET OF Certificate OPTIONAL, ... }
  const results: Uint8Array[] = []
  if (!asn1 || !Array.isArray(asn1.value)) return results

  const contentWrapper = asn1.value.find((node: any) => node?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node?.type === 0)
  const signedData = Array.isArray(contentWrapper?.value) ? contentWrapper.value[0] : null
  if (!signedData || !Array.isArray(signedData.value)) return results

  const certsNode = signedData.value.find((node: any) => node?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node?.type === 0)
  if (!certsNode || !Array.isArray(certsNode.value)) return results

  for (const certAsn1 of certsNode.value) {
    const derBinary: string = forge.asn1.toDer(certAsn1).getBytes()
    const certBytes = new Uint8Array(derBinary.length)
    for (let i = 0; i < derBinary.length; i += 1) {
      certBytes[i] = derBinary.charCodeAt(i)
    }
    results.push(certBytes)
  }

  return results
}

function extractApkSigningBlockCertificates(bytes: Uint8Array): Uint8Array[] {
  // Locate End of Central Directory (EOCD) -> Central Directory offset -> APK Signing Block magic "APK Sig Block 42"
  const minOffset = Math.max(0, bytes.length - 65557)
  let eocdOffset = -1
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) return []

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const centralDirOffset = view.getUint32(eocdOffset + 16, true)
  if (centralDirOffset < 32 || centralDirOffset > bytes.length) return []

  const magic = new TextDecoder('ascii').decode(bytes.subarray(centralDirOffset - 16, centralDirOffset))
  if (magic !== 'APK Sig Block 42') return []

  const blockSizeLow = view.getUint32(centralDirOffset - 24, true)
  const blockSizeHigh = view.getUint32(centralDirOffset - 20, true)
  if (blockSizeHigh !== 0) return []
  const blockStart = centralDirOffset - blockSizeLow - 8
  if (blockStart < 0 || blockStart + 8 > centralDirOffset - 24) return []

  const certs: Uint8Array[] = []
  let cursor = blockStart + 8
  const pairsEnd = centralDirOffset - 24

  while (cursor + 12 <= pairsEnd) {
    const pairLenLow = view.getUint32(cursor, true)
    const pairLenHigh = view.getUint32(cursor + 4, true)
    cursor += 8
    if (pairLenHigh !== 0 || pairLenLow < 4 || cursor + pairLenLow > pairsEnd) break

    const id = view.getUint32(cursor, true)
    const valueStart = cursor + 4
    const valueEnd = cursor + pairLenLow
    cursor = valueEnd

    // APK Signature Scheme v2 (0x7109871a) or v3 (0xf05368c0)
    if (id !== 0x7109871a && id !== 0xf05368c0) continue

    try {
      let pos = valueStart
      const signersLen = view.getUint32(pos, true)
      pos += 4
      const signersEnd = Math.min(valueEnd, pos + signersLen)

      while (pos + 4 <= signersEnd) {
        const signerLen = view.getUint32(pos, true)
        pos += 4
        const signerEnd = Math.min(signersEnd, pos + signerLen)
        if (pos + 4 > signerEnd) break

        // signedData length-prefixed
        const signedDataLen = view.getUint32(pos, true)
        pos += 4
        const signedDataStart = pos
        const signedDataEnd = Math.min(signerEnd, signedDataStart + signedDataLen)

        let sdPos = signedDataStart
        // Skip digests sequence
        if (sdPos + 4 > signedDataEnd) break
        const digestsLen = view.getUint32(sdPos, true)
        sdPos += 4 + digestsLen

        // Read certificates sequence
        if (sdPos + 4 > signedDataEnd) break
        const certsLen = view.getUint32(sdPos, true)
        sdPos += 4
        const certsEnd = Math.min(signedDataEnd, sdPos + certsLen)

        while (sdPos + 4 <= certsEnd) {
          const certLen = view.getUint32(sdPos, true)
          sdPos += 4
          if (sdPos + certLen > certsEnd) break
          certs.push(new Uint8Array(bytes.subarray(sdPos, sdPos + certLen)))
          sdPos += certLen
        }

        pos = signerEnd
      }
    } catch {
      // Ignore malformed signature scheme block and continue
    }
  }

  return certs
}

export async function extractFingerprintsFromAndroidPackage(bytes: Uint8Array): Promise<AndroidCertificateFingerprint[]> {
  if (!bytes || bytes.length === 0) {
    throw new AndroidFingerprintError('The Android package file is empty.')
  }

  let entries
  try {
    entries = listZipEntries(bytes)
  } catch {
    throw new AndroidFingerprintError('This file is not a valid ZIP-based Android .apk or .aab package.')
  }

  const forge = await getForge()
  const results: AndroidCertificateFingerprint[] = []
  const seenSha256 = new Set<string>()

  // 1. Check JAR v1 signatures in META-INF/*.RSA, *.DSA, *.EC
  const signatureEntries = entries.filter((entry) => /^META-INF\/[^/]+\.(rsa|dsa|ec)$/i.test(entry.name))
  for (const entry of signatureEntries) {
    const sigBytes = await extractZipEntry(bytes, entry)
    const binary = bytesToBinaryString(sigBytes)
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary))

    let extractedAny = false
    try {
      const p7 = forge.pkcs7.messageFromAsn1(asn1)
      const certs = Array.isArray(p7.certificates) ? p7.certificates : []
      for (const cert of certs) {
        const fp = buildFingerprintFromForgeCert(forge, cert, { source: entry.name })
        if (!seenSha256.has(fp.sha256)) {
          seenSha256.add(fp.sha256)
          results.push(fp)
          extractedAny = true
        }
      }
    } catch {
      // Fall back to raw ASN.1 certificate extraction for ECDSA/DSA PKCS#7 blocks
    }

    if (!extractedAny) {
      const rawCerts = extractCertDerNodesFromPkcs7SignedData(forge, asn1)
      for (const certBytes of rawCerts) {
        const fp = buildFingerprintFromDerBytes(forge, certBytes, { source: entry.name })
        if (!seenSha256.has(fp.sha256)) {
          seenSha256.add(fp.sha256)
          results.push(fp)
        }
      }
    }
  }

  // 2. Also check APK Signature Scheme v2 / v3 block if no v1 certificates were found
  if (results.length === 0) {
    const v2Certs = extractApkSigningBlockCertificates(bytes)
    for (const certBytes of v2Certs) {
      const fp = buildFingerprintFromDerBytes(forge, certBytes, { source: 'APK Signature Scheme v2/v3' })
      if (!seenSha256.has(fp.sha256)) {
        seenSha256.add(fp.sha256)
        results.push(fp)
      }
    }
  }

  if (results.length === 0) {
    throw new AndroidFingerprintError(
      'No signing certificate found in this APK/AAB (no META-INF/*.RSA, *.DSA, *.EC signature block or APK v2/v3 signing block). Make sure the package is signed.',
    )
  }

  return results
}
