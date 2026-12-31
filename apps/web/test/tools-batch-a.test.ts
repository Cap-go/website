import { afterAll, describe, expect, it } from 'bun:test'
import forge from 'node-forge'
import {
  AndroidFingerprintError,
  extractFingerprintsFromAndroidPackage,
  extractFingerprintsFromCertificate,
  extractFingerprintsFromP12,
} from '../src/lib/tools/androidFingerprints'
import { buildAasaJson, buildAssetLinksJson, buildNativeDeepLinkSnippets, validateAasaContent, validateAssetLinksContent } from '../src/lib/tools/deepLinkValidator'
import { createToolTranslator, interpolateToolMessage, readToolMessages } from '../src/lib/tools/i18n'
import { MobileProvisionError, matchCertificateWithProfile, parseMobileProvision } from '../src/lib/tools/mobileprovision'
import { P12ConversionError, convertCertificateToP12, inspectP12Bundle, repackLegacyP12, resetForgeCacheForTesting } from '../src/lib/tools/p12'
import { PRIVACY_API_CATEGORIES, PRIVACY_SDK_PRESETS, generatePrivacyManifestXml, validatePrivacyManifestXml } from '../src/lib/tools/privacyManifest'
import { createZipArchive } from '../src/lib/tools/zip'

afterAll(() => {
  resetForgeCacheForTesting()
})

function createTestCertAndKey(commonName: string, teamId = 'TEAM123456') {
  const keys = forge.pki.rsa.generateKeyPair(1024)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = '012345'
  cert.validity.notBefore = new Date(Date.now() - 24 * 60 * 60 * 1000)
  cert.validity.notAfter = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
  const attrs = [
    { name: 'commonName', value: commonName },
    { name: 'organizationName', value: 'Capgo Test Org' },
    { name: 'organizationalUnitName', value: teamId },
    { name: 'countryName', value: 'US' },
  ]
  cert.setSubject(attrs)
  cert.setIssuer(attrs)
  cert.sign(keys.privateKey, forge.md.sha256.create())

  const pemCert = forge.pki.certificateToPem(cert)
  const pemKey = forge.pki.privateKeyToPem(keys.privateKey)
  const derBinary = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  const derBytes = new Uint8Array(derBinary.length)
  for (let i = 0; i < derBinary.length; i += 1) {
    derBytes[i] = derBinary.charCodeAt(i)
  }
  const derBase64 = forge.util.encode64(derBinary)

  const sha1Digest = forge.md.sha1.create().update(derBinary).digest()
  const sha1Hex = sha1Digest.toHex().toUpperCase().match(/.{2}/g)!.join(':')
  const fbKeyHash = forge.util.encode64(sha1Digest.getBytes())
  const sha256Hex = forge.md.sha256.create().update(derBinary).digest().toHex().toUpperCase().match(/.{2}/g)!.join(':')

  return { keys, cert, pemCert, pemKey, derBytes, derBase64, sha1Hex, sha256Hex, fbKeyHash }
}

const primaryCert = createTestCertAndKey('Apple Distribution: Capgo Mobile (TEAM123456)', 'TEAM123456')
const otherCert = createTestCertAndKey('Apple Development: Other Team (OTHER99999)', 'OTHER99999')

function buildMockMobileProvisionBytes(options: { certBase64: string; getTaskAllow?: boolean; provisionsAllDevices?: boolean; devices?: string[] }): Uint8Array {
  const devicesXml = options.devices?.length ? `<key>ProvisionedDevices</key><array>${options.devices.map((d) => `<string>${d}</string>`).join('')}</array>` : ''
  const enterpriseXml = options.provisionsAllDevices ? '<key>ProvisionsAllDevices</key><true/>' : ''

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>AppIDName</key>
  <string>Capgo Demo App</string>
  <key>ApplicationIdentifierPrefix</key>
  <array><string>TEAM123456</string></array>
  <key>CreationDate</key>
  <date>2026-01-01T00:00:00Z</date>
  <key>DeveloperCertificates</key>
  <array>
    <data>${options.certBase64}</data>
  </array>
  <key>Entitlements</key>
  <dict>
    <key>application-identifier</key>
    <string>TEAM123456.app.capgo.demo</string>
    <key>aps-environment</key>
    <string>production</string>
    <key>get-task-allow</key>
    <${options.getTaskAllow ? 'true' : 'false'}/>
    <key>com.apple.developer.associated-domains</key>
    <array><string>applinks:capgo.app</string></array>
    <key>com.apple.security.application-groups</key>
    <array><string>group.app.capgo.demo</string></array>
  </dict>
  <key>ExpirationDate</key>
  <date>2030-01-01T00:00:00Z</date>
  <key>Name</key>
  <string>Capgo Demo Distribution</string>
  <key>Platform</key>
  <array><string>iOS</string></array>
  ${enterpriseXml}
  ${devicesXml}
  <key>TeamIdentifier</key>
  <array><string>TEAM123456</string></array>
  <key>TeamName</key>
  <string>Capgo Inc</string>
  <key>UUID</key>
  <string>11111111-2222-3333-4444-555555555555</string>
</dict>
</plist>`

  // Simulate binary CMS/PKCS#7 wrapper around XML plist
  const prefix = new Uint8Array([0x30, 0x82, 0x05, 0x10, 0x06, 0x09, 0x2a, 0x86, 0x48])
  const suffix = new Uint8Array([0x31, 0x00, 0x02, 0x01, 0x01])
  const xmlBytes = new TextEncoder().encode(xml)
  const combined = new Uint8Array(prefix.length + xmlBytes.length + suffix.length)
  combined.set(prefix, 0)
  combined.set(xmlBytes, prefix.length)
  combined.set(suffix, prefix.length + xmlBytes.length)
  return combined
}

describe('mobileprovision.ts', () => {
  it('parses CMS-wrapped .mobileprovision profiles and detects profile types', async () => {
    const adHocBytes = buildMockMobileProvisionBytes({
      certBase64: primaryCert.derBase64,
      getTaskAllow: false,
      devices: ['00008110-000112233445566E', '00008120-000998877665544A'],
    })

    const profile = await parseMobileProvision(adHocBytes)
    expect(profile.name).toBe('Capgo Demo Distribution')
    expect(profile.uuid).toBe('11111111-2222-3333-4444-555555555555')
    expect(profile.teamName).toBe('Capgo Inc')
    expect(profile.teamId).toBe('TEAM123456')
    expect(profile.bundleId).toBe('app.capgo.demo')
    expect(profile.applicationIdentifier).toBe('TEAM123456.app.capgo.demo')
    expect(profile.apsEnvironment).toBe('production')
    expect(profile.associatedDomains).toEqual(['applinks:capgo.app'])
    expect(profile.appGroups).toEqual(['group.app.capgo.demo'])
    expect(profile.profileType).toBe('Ad Hoc')
    expect(profile.provisionedDevices).toHaveLength(2)
    expect(profile.developerCertificates).toHaveLength(1)
    expect(profile.developerCertificates[0].sha256).toBe(primaryCert.sha256Hex)
    expect(profile.developerCertificates[0].sha1).toBe(primaryCert.sha1Hex)

    const devProfile = await parseMobileProvision(buildMockMobileProvisionBytes({ certBase64: primaryCert.derBase64, getTaskAllow: true, devices: ['UDID-1'] }))
    expect(devProfile.profileType).toBe('Development')

    const appStoreProfile = await parseMobileProvision(buildMockMobileProvisionBytes({ certBase64: primaryCert.derBase64, getTaskAllow: false }))
    expect(appStoreProfile.profileType).toBe('App Store')

    const enterpriseProfile = await parseMobileProvision(buildMockMobileProvisionBytes({ certBase64: primaryCert.derBase64, provisionsAllDevices: true }))
    expect(enterpriseProfile.profileType).toBe('Enterprise')
  })

  it('matches .cer, .pem, and .p12 certificates against embedded DeveloperCertificates', async () => {
    const profile = await parseMobileProvision(buildMockMobileProvisionBytes({ certBase64: primaryCert.derBase64 }))

    const cerMatch = await matchCertificateWithProfile(profile, primaryCert.derBytes)
    expect(cerMatch.matched).toBe(true)
    expect(cerMatch.certificateSha256).toBe(primaryCert.sha256Hex)

    const pemMatch = await matchCertificateWithProfile(profile, new TextEncoder().encode(primaryCert.pemCert))
    expect(pemMatch.matched).toBe(true)

    const p12 = await convertCertificateToP12({
      certificate: primaryCert.derBytes,
      privateKey: primaryCert.pemKey,
      password: 'secret-password',
    })
    const p12Match = await matchCertificateWithProfile(profile, p12.bytes, 'secret-password')
    expect(p12Match.matched).toBe(true)

    const mismatch = await matchCertificateWithProfile(profile, otherCert.derBytes)
    expect(mismatch.matched).toBe(false)
    expect(mismatch.certificateSha256).toBe(otherCert.sha256Hex)
  })

  it('throws MobileProvisionError on invalid files', async () => {
    await expect(parseMobileProvision(new TextEncoder().encode('not a plist'))).rejects.toThrow(MobileProvisionError)
  })
})

describe('p12.ts inspection and legacy repack', () => {
  it('converts .cer + .key -> .p12, inspects bundle metadata, and repacks legacy .p12', async () => {
    const converted = await convertCertificateToP12({
      certificate: primaryCert.derBytes,
      privateKey: primaryCert.pemKey,
      password: 'initial-password',
    })

    const inspected = await inspectP12Bundle(converted.bytes, 'initial-password')
    expect(inspected.commonName).toBe('Apple Distribution: Capgo Mobile (TEAM123456)')
    expect(inspected.teamId).toBe('TEAM123456')
    expect(inspected.organization).toBe('Capgo Test Org')
    expect(inspected.hasPrivateKey).toBe(true)
    expect(inspected.certificateCount).toBe(1)
    expect(inspected.sha1Fingerprint).toBe(primaryCert.sha1Hex)
    expect(inspected.sha256Fingerprint).toBe(primaryCert.sha256Hex)
    expect(inspected.expired).toBe(false)
    expect(inspected.base64.length).toBeGreaterThan(100)

    const repacked = await repackLegacyP12(converted.bytes, 'initial-password', 'new-legacy-password')
    expect(repacked.fileName.endsWith('-compatible.p12')).toBe(true)

    const repackedInfo = await inspectP12Bundle(repacked.bytes, 'new-legacy-password')
    expect(repackedInfo.sha256Fingerprint).toBe(primaryCert.sha256Hex)
    expect(repackedInfo.hasPrivateKey).toBe(true)
  })

  it('rejects wrong passwords cleanly with P12ConversionError', async () => {
    const converted = await convertCertificateToP12({
      certificate: primaryCert.derBytes,
      privateKey: primaryCert.pemKey,
      password: 'correct-password',
    })

    await expect(inspectP12Bundle(converted.bytes, 'wrong-password')).rejects.toThrow(P12ConversionError)
    await expect(repackLegacyP12(converted.bytes, 'wrong-password', 'next')).rejects.toThrow(P12ConversionError)
  })
})

describe('androidFingerprints.ts', () => {
  it('extracts SHA-1, SHA-256, and Facebook Base64 Key Hash from PEM, DER, and .p12', async () => {
    const fromDer = await extractFingerprintsFromCertificate(primaryCert.derBytes)
    expect(fromDer.sha1).toBe(primaryCert.sha1Hex)
    expect(fromDer.sha256).toBe(primaryCert.sha256Hex)
    expect(fromDer.facebookKeyHash).toBe(primaryCert.fbKeyHash)
    expect(fromDer.facebookKeyHash).toHaveLength(28)

    const fromPem = await extractFingerprintsFromCertificate(new TextEncoder().encode(primaryCert.pemCert))
    expect(fromPem.sha256).toBe(primaryCert.sha256Hex)
    expect(fromPem.facebookKeyHash).toBe(primaryCert.fbKeyHash)

    const p12 = await convertCertificateToP12({
      certificate: primaryCert.derBytes,
      privateKey: primaryCert.pemKey,
      password: 'android-password',
    })
    const fromP12 = await extractFingerprintsFromP12(p12.bytes, 'android-password')
    expect(fromP12).toHaveLength(1)
    expect(fromP12[0].sha1).toBe(primaryCert.sha1Hex)
    expect(fromP12[0].sha256).toBe(primaryCert.sha256Hex)
    expect(fromP12[0].facebookKeyHash).toBe(primaryCert.fbKeyHash)
  })

  it('extracts signing certificate fingerprints from META-INF/*.RSA inside an APK/AAB ZIP', async () => {
    const p7 = forge.pkcs7.createSignedData()
    p7.content = forge.util.createBuffer('META-INF/CERT.SF dummy content')
    p7.addCertificate(primaryCert.cert)
    p7.addSigner({
      key: primaryCert.keys.privateKey,
      certificate: primaryCert.cert,
      digestAlgorithm: forge.pki.oids.sha256,
    })
    p7.sign({ detached: true })
    const p7DerBinary = forge.asn1.toDer(p7.toAsn1()).getBytes()
    const p7Bytes = new Uint8Array(p7DerBinary.length)
    for (let i = 0; i < p7DerBinary.length; i += 1) {
      p7Bytes[i] = p7DerBinary.charCodeAt(i)
    }

    const apkZip = createZipArchive([
      { name: 'AndroidManifest.xml', data: new TextEncoder().encode('binary-manifest') },
      { name: 'META-INF/CERT.RSA', data: p7Bytes },
    ])

    const extracted = await extractFingerprintsFromAndroidPackage(apkZip)
    expect(extracted).toHaveLength(1)
    expect(extracted[0].sha1).toBe(primaryCert.sha1Hex)
    expect(extracted[0].sha256).toBe(primaryCert.sha256Hex)
    expect(extracted[0].facebookKeyHash).toBe(primaryCert.fbKeyHash)
    expect(extracted[0].source).toBe('META-INF/CERT.RSA')
  })

  it('throws AndroidFingerprintError for unsigned ZIP packages', async () => {
    const unsignedZip = createZipArchive([{ name: 'AndroidManifest.xml', data: new TextEncoder().encode('hello') }])
    await expect(extractFingerprintsFromAndroidPackage(unsignedZip)).rejects.toThrow(AndroidFingerprintError)
  })
})

describe('deepLinkValidator.ts', () => {
  const validSha256 = '14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5'

  it('builds and validates AASA JSON including exclusions, webcredentials, and App Clips', () => {
    const json = buildAasaJson({
      teamId: 'TEAM123456',
      bundleId: 'com.capgo.app',
      paths: ['/app/*', 'NOT /admin/*'],
      includeWebCredentials: true,
      includeAppClips: true,
    })

    const validation = validateAasaContent(json)
    expect(validation.valid).toBe(true)
    expect(validation.errors).toEqual([])
    expect(validation.appIds).toContain('TEAM123456.com.capgo.app')
    expect(validation.appIds).toContain('TEAM123456.com.capgo.app.Clip')

    const parsed = JSON.parse(json)
    expect(parsed.applinks.details[0].components).toEqual([{ '/': '/app/*' }, { '/': '/admin/*', exclude: true }])
    expect(parsed.webcredentials.apps).toEqual(['TEAM123456.com.capgo.app'])
  })

  it('detects invalid AASA JSON and legacy warnings', () => {
    expect(validateAasaContent('{invalid').valid).toBe(false)
    expect(validateAasaContent('[]').valid).toBe(false)
    expect(validateAasaContent('{}').valid).toBe(false)

    const legacy = validateAasaContent(
      JSON.stringify({
        applinks: {
          apps: [],
          details: [{ appID: 'TEAM123456.com.capgo.app', paths: ['*'] }],
        },
      }),
    )
    expect(legacy.valid).toBe(true)
    expect(legacy.warnings.some((w) => w.includes('legacy'))).toBe(true)
  })

  it('builds and validates assetlinks.json and native XML snippets', () => {
    const assetLinks = buildAssetLinksJson({
      packageName: 'com.capgo.app',
      sha256Fingerprints: [validSha256],
    })

    const validation = validateAssetLinksContent(assetLinks)
    expect(validation.valid).toBe(true)
    expect(validation.errors).toEqual([])
    expect(validation.packages).toEqual(['com.capgo.app'])

    const badFingerprint = validateAssetLinksContent(
      JSON.stringify([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'com.capgo.app',
            sha256_cert_fingerprints: ['NOT:A:VALID:HASH'],
          },
        },
      ]),
    )
    expect(badFingerprint.valid).toBe(false)

    const snippets = buildNativeDeepLinkSnippets({
      domain: 'https://app.capgo.app/path',
      scheme: 'capgo://',
      bundleId: 'com.capgo.app',
      packageName: 'com.capgo.app',
    })
    expect(snippets.iosEntitlements).toContain('applinks:app.capgo.app')
    expect(snippets.androidManifest).toContain('android:autoVerify="true"')
    expect(snippets.androidManifest).toContain('android:host="app.capgo.app"')
    expect(snippets.androidManifest).toContain('android:scheme="capgo"')
  })
})

describe('privacyManifest.ts', () => {
  it('exposes official Apple Required Reason API categories and SDK presets', () => {
    expect(PRIVACY_API_CATEGORIES.map((c) => c.id)).toEqual([
      'NSPrivacyAccessedAPICategoryUserDefaults',
      'NSPrivacyAccessedAPICategoryFileTimestamp',
      'NSPrivacyAccessedAPICategorySystemBootTime',
      'NSPrivacyAccessedAPICategoryDiskSpace',
      'NSPrivacyAccessedAPICategoryActiveKeyboards',
    ])
    expect(PRIVACY_SDK_PRESETS.map((p) => p.id)).toEqual(['capacitor-core', 'capacitor-preferences', 'firebase', 'admob', 'stripe', 'sentry', 'appsflyer'])
  })

  it('generates valid PrivacyInfo.xcprivacy XML and validates it cleanly', () => {
    const xml = generatePrivacyManifestXml({
      tracking: true,
      trackingDomains: ['googleads.g.doubleclick.net'],
      accessedApiTypes: [
        { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1', '1C8F.1'] },
        { category: 'NSPrivacyAccessedAPICategoryFileTimestamp', reasons: ['C617.1'] },
        { category: 'NSPrivacyAccessedAPICategorySystemBootTime', reasons: ['35F9.1'] },
        { category: 'NSPrivacyAccessedAPICategoryDiskSpace', reasons: ['E174.1'] },
      ],
      collectedDataTypes: [
        {
          type: 'NSPrivacyCollectedDataTypeCrashData',
          linked: false,
          tracking: false,
          purposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
      ],
    })

    const result = validatePrivacyManifestXml(xml)
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.summary.tracking).toBe(true)
    expect(result.summary.trackingDomainsCount).toBe(1)
    expect(result.summary.apiCategoriesCount).toBe(4)
    expect(result.summary.collectedDataTypesCount).toBe(1)
  })

  it('flags missing top-level keys and invalid Apple reason codes', () => {
    const invalidXml = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <true/>
  <key>NSPrivacyTrackingDomains</key>
  <array/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>INVALID.9</string>
      </array>
    </dict>
  </array>
</dict>
</plist>`

    const result = validatePrivacyManifestXml(invalidXml)
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('INVALID.9'))).toBe(true)
    expect(result.warnings.some((w) => w.includes('NSPrivacyTrackingDomains'))).toBe(true)

    const minimalApiOnlyXml = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>CA92.1</string>
      </array>
    </dict>
  </array>
</dict>
</plist>`
    const minimalResult = validatePrivacyManifestXml(minimalApiOnlyXml)
    expect(minimalResult.valid).toBe(true)
    expect(minimalResult.errors).toEqual([])
  })

  it('rejects malformed XML with unclosed tags and places XML declaration first in entitlements', () => {
    const validXml = generatePrivacyManifestXml({
      tracking: false,
      trackingDomains: [],
      accessedApiTypes: [],
    })
    const brokenXml = validXml.replace('</dict>', '')
    const brokenResult = validatePrivacyManifestXml(brokenXml)
    expect(brokenResult.valid).toBe(false)
    expect(brokenResult.errors.some((e) => e.includes('Malformed XML'))).toBe(true)

    const snippets = buildNativeDeepLinkSnippets({
      domain: 'app.example.com',
      scheme: 'myapp',
      bundleId: 'com.example.app',
      packageName: 'com.example.app',
    })
    expect(snippets.iosEntitlements.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
  })
})

describe('i18n.ts', () => {
  it('interpolates parameters and falls back cleanly without DOM', () => {
    expect(interpolateToolMessage('Valid ({days} days remaining)', { days: 42 })).toBe('Valid (42 days remaining)')
    expect(interpolateToolMessage('Keep {missing} token', { other: 1 })).toBe('Keep {missing} token')

    const { t } = createToolTranslator({ greeting: 'Loaded {name}' })
    expect(t('greeting', { name: 'profile.mobileprovision' })).toBe('Loaded profile.mobileprovision')
    expect(t('unknownKey')).toBe('unknownKey')
  })

  it('reads localized messages from a container node with data-tool-key spans', () => {
    const fakeContainer = {
      querySelectorAll: () => [
        { dataset: { toolKey: 'copy' }, textContent: '  Copier  ' },
        { dataset: { toolKey: 'status' }, textContent: 'Actif ({days} jours)' },
      ],
    } as unknown as ParentNode

    const messages = readToolMessages(fakeContainer)
    expect(messages).toEqual({
      copy: 'Copier',
      status: 'Actif ({days} jours)',
    })
  })
})
