// Browser-safe .cer + private key -> .p12 conversion.
// node-forge is loaded lazily so the library only ships when the converter is used.

export class P12ConversionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'P12ConversionError'
  }
}

export interface P12ConversionInput {
  certificate: Uint8Array
  privateKey: string
  password: string
}

export interface P12ConversionResult {
  bytes: Uint8Array
  base64: string
  fileName: string
  summary: {
    commonName: string
    teamId: string
    expiresAt: Date
    expired: boolean
  }
}

let forgePromise: Promise<any> | undefined

export function resetForgeCacheForTesting(): void {
  forgePromise = undefined
}

export async function getForge(loader: () => Promise<any> = () => import('node-forge')): Promise<any> {
  forgePromise ??= loader()
    .then((module) => module?.default ?? module)
    .catch((error) => {
      forgePromise = undefined
      throw error
    })
  return await forgePromise
}

function bytesToBinaryString(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return binary
}

function binaryStringToBytes(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function parseCertificate(forge: any, data: Uint8Array): any {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(data)
  try {
    if (text.includes('-----BEGIN CERTIFICATE-----')) {
      return forge.pki.certificateFromPem(text)
    }
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(bytesToBinaryString(data)))
    return forge.pki.certificateFromAsn1(asn1)
  } catch {
    throw new P12ConversionError('The certificate file could not be read. Select the .cer file downloaded from Apple Developer (DER or PEM format).')
  }
}

function parsePrivateKey(forge: any, pem: string): any {
  const text = pem.trim()
  if (text.includes('-----BEGIN ENCRYPTED PRIVATE KEY-----') || /Proc-Type:\s*4,ENCRYPTED/.test(text)) {
    throw new P12ConversionError('This private key is encrypted. Use the unencrypted .pem key from step 1, or decrypt it first with openssl.')
  }
  if (!text.includes('-----BEGIN RSA PRIVATE KEY-----') && !text.includes('-----BEGIN PRIVATE KEY-----')) {
    throw new P12ConversionError('The private key file is not a PEM private key. Select the ios-private-key.pem file you downloaded in step 1.')
  }
  try {
    return forge.pki.privateKeyFromPem(text)
  } catch {
    throw new P12ConversionError('The private key could not be read. Apple signing certificates use RSA keys; select the RSA .pem key from step 1.')
  }
}

function getSubjectField(certificate: any, shortName: string): string {
  const field = certificate.subject.getField(shortName)
  return field?.value ? String(field.value) : ''
}

function toSafeFileName(value: string): string {
  const cleaned = value
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return cleaned || 'certificate'
}

export async function convertCertificateToP12(input: P12ConversionInput): Promise<P12ConversionResult> {
  if (!input.password) {
    throw new P12ConversionError('Enter a password to protect the .p12 file.')
  }

  const forge = await getForge()
  const certificate = parseCertificate(forge, input.certificate)
  const privateKey = parsePrivateKey(forge, input.privateKey)

  const publicKey = certificate.publicKey
  if (!publicKey?.n || !publicKey?.e) {
    throw new P12ConversionError('This certificate does not contain an RSA public key, so it cannot be paired with the private key.')
  }
  if (!publicKey.n.equals(privateKey.n) || !publicKey.e.equals(privateKey.e)) {
    throw new P12ConversionError('The certificate does not match this private key. Use the private key generated together with the CSR you uploaded to Apple for this certificate.')
  }

  const commonName = getSubjectField(certificate, 'CN') || 'Apple certificate'
  const teamId = getSubjectField(certificate, 'OU')

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(privateKey, [certificate], input.password, {
    algorithm: '3des',
    friendlyName: commonName,
    generateLocalKeyId: true,
  })
  const der: string = forge.asn1.toDer(p12Asn1).getBytes()
  const expiresAt: Date = certificate.validity.notAfter

  return {
    bytes: binaryStringToBytes(der),
    base64: forge.util.encode64(der),
    fileName: `${toSafeFileName(commonName)}.p12`,
    summary: {
      commonName,
      teamId,
      expiresAt,
      expired: expiresAt.getTime() < Date.now(),
    },
  }
}

export interface P12InspectionResult {
  commonName: string
  organization: string
  teamId: string
  issuerCommonName: string
  serialNumber: string
  validFrom: Date
  expiresAt: Date
  expired: boolean
  daysRemaining: number
  sha1Fingerprint: string
  sha256Fingerprint: string
  hasPrivateKey: boolean
  certificateCount: number
  friendlyName: string
  base64: string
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

function fingerprintCertificate(forge: any, certificate: any): { sha1: string; sha256: string } {
  const derBytes: string = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes()
  const sha1 = forge.md.sha1.create().update(derBytes).digest().toHex()
  const sha256 = forge.md.sha256.create().update(derBytes).digest().toHex()
  return { sha1: formatColonHex(sha1), sha256: formatColonHex(sha256) }
}

export async function inspectP12Bundle(p12Bytes: Uint8Array, password: string): Promise<P12InspectionResult> {
  const forge = await getForge()
  const binary = bytesToBinaryString(p12Bytes)
  let p12: any
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary))
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password)
  } catch {
    throw new P12ConversionError('Could not unlock this .p12 file. Verify the password and confirm the file is a valid PKCS#12 archive.')
  }

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  const keyBags = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
  ]

  const validCertBags = certBags.filter((bag: any) => Boolean(bag?.cert))
  const privateKey = keyBags.find((bag: any) => Boolean(bag?.key))?.key
  const matchedCertBag =
    (privateKey?.n && privateKey?.e
      ? validCertBags.find((bag: any) => {
          const pub = bag.cert?.publicKey
          return Boolean(pub?.n && pub?.e && pub.n.equals(privateKey.n) && pub.e.equals(privateKey.e))
        })
      : undefined) ?? validCertBags[0]

  if (!matchedCertBag?.cert) {
    throw new P12ConversionError('This .p12 archive does not contain an X.509 certificate.')
  }

  const cert = matchedCertBag.cert
  const commonName = getSubjectField(cert, 'CN') || 'Certificate'
  const organization = getSubjectField(cert, 'O')
  const teamId = getSubjectField(cert, 'OU')
  const issuerField = cert.issuer?.getField?.('CN')
  const issuerCommonName = issuerField?.value ? String(issuerField.value) : ''
  const validFrom: Date = cert.validity.notBefore
  const expiresAt: Date = cert.validity.notAfter
  const daysRemaining = Math.floor((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  const { sha1, sha256 } = fingerprintCertificate(forge, cert)
  const friendlyNameAttr = matchedCertBag.attributes?.friendlyName?.[0]
  const friendlyName = typeof friendlyNameAttr === 'string' ? friendlyNameAttr : commonName

  return {
    commonName,
    organization,
    teamId,
    issuerCommonName,
    serialNumber: String(cert.serialNumber ?? '').toUpperCase(),
    validFrom,
    expiresAt,
    expired: expiresAt.getTime() < Date.now(),
    daysRemaining,
    sha1Fingerprint: sha1,
    sha256Fingerprint: sha256,
    hasPrivateKey: keyBags.some((bag: any) => Boolean(bag?.key)),
    certificateCount: certBags.filter((bag: any) => Boolean(bag?.cert)).length,
    friendlyName,
    base64: forge.util.encode64(binary),
  }
}

export async function repackLegacyP12(p12Bytes: Uint8Array, currentPassword: string, newPassword: string): Promise<P12ConversionResult> {
  if (!newPassword) {
    throw new P12ConversionError('Enter an output password for the re-packed .p12 file.')
  }
  const forge = await getForge()
  const binary = bytesToBinaryString(p12Bytes)
  let p12: any
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binary))
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, currentPassword)
  } catch {
    throw new P12ConversionError('Could not unlock the source .p12 file. Check the current password and try again.')
  }

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  const keyBags = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
  ]
  const certs = certBags.map((bag: any) => bag?.cert).filter(Boolean)
  const privateKey = keyBags.find((bag: any) => Boolean(bag?.key))?.key

  if (!certs.length || !privateKey) {
    throw new P12ConversionError('The source .p12 must contain both a private key and at least one certificate to repack.')
  }

  const matchingIndex = certs.findIndex((cert: any) => {
    const pub = cert?.publicKey
    return Boolean(pub?.n && pub?.e && privateKey?.n && privateKey?.e && pub.n.equals(privateKey.n) && pub.e.equals(privateKey.e))
  })
  if (matchingIndex === -1 && privateKey?.n && privateKey?.e) {
    throw new P12ConversionError('None of the certificates in this .p12 archive match its private key.')
  }
  const leafIndex = matchingIndex >= 0 ? matchingIndex : 0
  const leaf = certs[leafIndex]
  const orderedCerts = [leaf, ...certs.filter((_: any, index: number) => index !== leafIndex)]
  const commonName = getSubjectField(leaf, 'CN') || 'Apple certificate'
  const teamId = getSubjectField(leaf, 'OU')
  const repackedAsn1 = forge.pkcs12.toPkcs12Asn1(privateKey, orderedCerts, newPassword, {
    algorithm: '3des',
    friendlyName: commonName,
    generateLocalKeyId: true,
  })
  const der: string = forge.asn1.toDer(repackedAsn1).getBytes()
  const expiresAt: Date = leaf.validity.notAfter

  return {
    bytes: binaryStringToBytes(der),
    base64: forge.util.encode64(der),
    fileName: `${toSafeFileName(commonName)}-compatible.p12`,
    summary: {
      commonName,
      teamId,
      expiresAt,
      expired: expiresAt.getTime() < Date.now(),
    },
  }
}
