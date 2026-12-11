import { describe, expect, it } from 'bun:test'
import { analyzeMobilePackage, inspectElf16KbAlignment, parseAndroidBinaryXmlStrings, parseBinaryPlist } from '../src/lib/tools/binaryAnalyzer'
import {
  ANDROID_MIPMAP_SPECS,
  buildAndroidAdaptiveIconXml,
  buildIosContentsJson,
  CAPACITOR_ASSET_SPECS,
  IOS_APP_ICON_SPECS,
  normalizeHexColor,
} from '../src/lib/tools/iconManifest'
import { generatePermissionSnippets, MOBILE_CAPABILITIES } from '../src/lib/tools/permissionsGenerator'
import { generateSafeAreaCode, getSafeAreaPreset, SAFE_AREA_PRESETS } from '../src/lib/tools/safeAreaPresets'
import { crc32, createZipArchive, extractZipEntry, listZipEntries } from '../src/lib/tools/zip'

function buildElf64(loadAlignments: number[], bigEndian = false): Uint8Array {
  const phOff = 64
  const phEntSize = 56
  const totalSize = phOff + loadAlignments.length * phEntSize
  const bytes = new Uint8Array(totalSize)
  const view = new DataView(bytes.buffer)
  const le = !bigEndian

  // Magic + ELFCLASS64 + endianness
  bytes[0] = 0x7f
  bytes[1] = 0x45
  bytes[2] = 0x4c
  bytes[3] = 0x46
  bytes[4] = 2 // 64-bit
  bytes[5] = le ? 1 : 2

  view.setBigUint64(32, BigInt(phOff), le)
  view.setUint16(54, phEntSize, le)
  view.setUint16(56, loadAlignments.length, le)

  loadAlignments.forEach((align, idx) => {
    const off = phOff + idx * phEntSize
    view.setUint32(off, 1, le) // PT_LOAD
    view.setBigUint64(off + 48, BigInt(align), le)
  })

  return bytes
}

function buildMinimalBplist00(entries: Array<[string, string]>): Uint8Array {
  // Objects: [0] = root dict, [1..n] = keys, [n+1..2n] = values
  const n = entries.length
  const numObjects = 1 + n * 2
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = [encoder.encode('bplist00')]
  const offsets: number[] = []
  let cursor = 8

  // Object 0: dict with n entries (supports n < 15)
  offsets.push(cursor)
  const dictObj = new Uint8Array(1 + n * 2)
  dictObj[0] = 0xd0 | n
  for (let i = 0; i < n; i += 1) {
    dictObj[1 + i] = 1 + i // key ref
    dictObj[1 + n + i] = 1 + n + i // val ref
  }
  parts.push(dictObj)
  cursor += dictObj.length

  const writeAscii = (str: string) => {
    const raw = encoder.encode(str)
    offsets.push(cursor)
    if (raw.length < 15) {
      const obj = new Uint8Array(1 + raw.length)
      obj[0] = 0x50 | raw.length
      obj.set(raw, 1)
      parts.push(obj)
      cursor += obj.length
    } else {
      const obj = new Uint8Array(3 + raw.length)
      obj[0] = 0x5f
      obj[1] = 0x10 // 1-byte int length
      obj[2] = raw.length
      obj.set(raw, 3)
      parts.push(obj)
      cursor += obj.length
    }
  }

  for (const [k] of entries) writeAscii(k)
  for (const [, v] of entries) writeAscii(v)

  const offsetTableOffset = cursor
  const offsetTable = new Uint8Array(numObjects * 2)
  const offView = new DataView(offsetTable.buffer)
  for (let i = 0; i < numObjects; i += 1) {
    offView.setUint16(i * 2, offsets[i], false)
  }
  parts.push(offsetTable)
  cursor += offsetTable.length

  const trailer = new Uint8Array(32)
  const tView = new DataView(trailer.buffer)
  trailer[6] = 2 // offsetIntSize
  trailer[7] = 1 // objectRefSize
  tView.setBigUint64(8, BigInt(numObjects), false)
  tView.setBigUint64(16, 0n, false) // topObject = 0
  tView.setBigUint64(24, BigInt(offsetTableOffset), false)
  parts.push(trailer)

  const total = parts.reduce((sum, p) => sum + p.length, 0)
  const out = new Uint8Array(total)
  let pos = 0
  for (const p of parts) {
    out.set(p, pos)
    pos += p.length
  }
  return out
}

function buildMinimalAxml(strings: string[]): Uint8Array {
  const encoder = new TextEncoder()
  const encodedStrings = strings.map((s) => {
    const utf8 = encoder.encode(s)
    const buf = new Uint8Array(2 + utf8.length + 1)
    buf[0] = s.length
    buf[1] = utf8.length
    buf.set(utf8, 2)
    buf[2 + utf8.length] = 0
    return buf
  })

  const poolHeaderSize = 28
  const offsetsBytes = strings.length * 4
  const stringsStart = poolHeaderSize + offsetsBytes
  const rawPoolDataLen = encodedStrings.reduce((sum, b) => sum + b.length, 0)
  const paddedPoolDataLen = Math.ceil(rawPoolDataLen / 4) * 4
  const poolChunkSize = stringsStart + paddedPoolDataLen

  const totalSize = 8 + poolChunkSize
  const out = new Uint8Array(totalSize)
  const view = new DataView(out.buffer)

  // RES_XML_TYPE header
  view.setUint16(0, 0x0003, true)
  view.setUint16(2, 0x0008, true)
  view.setUint32(4, totalSize, true)

  // RES_STRING_POOL_TYPE chunk at offset 8
  view.setUint16(8, 0x0001, true)
  view.setUint16(10, poolHeaderSize, true)
  view.setUint32(12, poolChunkSize, true)
  view.setUint32(16, strings.length, true) // stringCount
  view.setUint32(20, 0, true) // styleCount
  view.setUint32(24, 0x0100, true) // FLAG_UTF8
  view.setUint32(28, stringsStart, true) // stringsStart
  view.setUint32(32, 0, true) // stylesStart

  let rel = 0
  for (let i = 0; i < encodedStrings.length; i += 1) {
    view.setUint32(8 + poolHeaderSize + i * 4, rel, true)
    out.set(encodedStrings[i], 8 + stringsStart + rel)
    rel += encodedStrings[i].length
  }

  return out
}

describe('zip.ts round-trip archive helpers', () => {
  it('creates, lists, and extracts UTF-8 and binary ZIP entries cleanly', async () => {
    const encoder = new TextEncoder()
    const decoder = new TextDecoder()
    const binaryPayload = new Uint8Array([0, 1, 2, 127, 128, 254, 255])

    const archive = createZipArchive([
      { name: 'ios/AppIcon.appiconset/Contents.json', data: encoder.encode('{"ok":true}') },
      { name: 'assets/raw.bin', data: binaryPayload },
    ])

    const entries = listZipEntries(archive)
    expect(entries).toHaveLength(2)
    expect(entries[0].name).toBe('ios/AppIcon.appiconset/Contents.json')
    expect(entries[1].name).toBe('assets/raw.bin')
    expect(entries[1].crc32).toBe(crc32(binaryPayload))

    const extractedJson = await extractZipEntry(archive, entries[0])
    expect(decoder.decode(extractedJson)).toBe('{"ok":true}')

    const extractedBin = await extractZipEntry(archive, entries[1])
    expect(Array.from(extractedBin)).toEqual(Array.from(binaryPayload))
  })

  it('rejects non-ZIP byte arrays with a clear error', () => {
    expect(() => listZipEntries(new Uint8Array([1, 2, 3, 4]))).toThrow(/not a valid ZIP archive/i)
  })
})

describe('binaryAnalyzer.ts ELF64, plist, AXML, and package inspection', () => {
  it('correctly evaluates 16KB aligned vs 4KB unaligned ELF64 binaries', () => {
    const aligned16 = inspectElf16KbAlignment(buildElf64([16384, 65536]))
    expect(aligned16).toEqual({ isElf64: true, minLoadAlign: 16384, aligned16Kb: true })

    const unaligned4 = inspectElf16KbAlignment(buildElf64([4096]))
    expect(unaligned4).toEqual({ isElf64: true, minLoadAlign: 4096, aligned16Kb: false })

    const mixedSegments = inspectElf16KbAlignment(buildElf64([16384, 4096]))
    expect(mixedSegments).toEqual({ isElf64: true, minLoadAlign: 4096, aligned16Kb: false })

    const nonElf = inspectElf16KbAlignment(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))
    expect(nonElf).toEqual({ isElf64: false, minLoadAlign: 0, aligned16Kb: false })
  })

  it('decodes protobuf AAB manifests without dropping 50-byte permission strings or misreporting service attributes', () => {
    const encoder = new TextEncoder()
    const encodeVarint = (n: number): number[] => {
      const out: number[] = []
      let v = n >>> 0
      while (v >= 0x80) {
        out.push((v & 0x7f) | 0x80)
        v >>>= 7
      }
      out.push(v)
      return out
    }
    const fieldBytes = (fieldNumber: number, payload: Uint8Array): Uint8Array => {
      const tag = encodeVarint((fieldNumber << 3) | 2)
      const len = encodeVarint(payload.length)
      const buf = new Uint8Array(tag.length + len.length + payload.length)
      buf.set(tag, 0)
      buf.set(len, tag.length)
      buf.set(payload, tag.length + len.length)
      return buf
    }
    const concat = (...parts: Uint8Array[]): Uint8Array => {
      const total = parts.reduce((acc, p) => acc + p.length, 0)
      const out = new Uint8Array(total)
      let offset = 0
      for (const p of parts) {
        out.set(p, offset)
        offset += p.length
      }
      return out
    }
    const fieldVarint = (fieldNumber: number, value: number): Uint8Array => {
      const tag = encodeVarint((fieldNumber << 3) | 0)
      const val = encodeVarint(value)
      return new Uint8Array([...tag, ...val])
    }
    const attr = (name: string, value: string) => concat(fieldBytes(2, encoder.encode(name)), fieldBytes(3, encoder.encode(value)))
    const compiledIntAttr = (name: string, resourceId: number, intValue: number) => {
      // XmlAttribute.name = 2, resource_id = 5, compiled_item = 6 -> Item.prim = 7 -> Primitive.int_decimal_value = 6
      const prim = fieldVarint(6, intValue)
      const item = fieldBytes(7, prim)
      return concat(fieldBytes(2, encoder.encode(name)), fieldVarint(5, resourceId), fieldBytes(6, item))
    }
    const elem = (name: string, attrs: Uint8Array[], children: Uint8Array[] = []) =>
      concat(fieldBytes(3, encoder.encode(name)), ...attrs.map((a) => fieldBytes(4, a)), ...children.map((c) => fieldBytes(5, c)))
    const node = (elementBytes: Uint8Array) => fieldBytes(1, elementBytes)

    const usesSdkNode = node(
      elem('uses-sdk', [compiledIntAttr('minSdkVersion', 0x0101020c, 24), compiledIntAttr('targetSdkVersion', 0x01010270, 35)]),
    )
    const usesPermNode = node(elem('uses-permission', [attr('name', 'android.permission.READ_MEDIA_VISUAL_USER_SELECTED')]))
    const serviceNode = node(elem('service', [attr('permission', 'android.permission.BIND_JOB_SERVICE')]))
    const rootManifest = node(
      elem(
        'manifest',
        [attr('package', 'app.capgo.proto'), attr('versionName', '3.2.1'), compiledIntAttr('versionCode', 0x0101021b, 42)],
        [usesSdkNode, usesPermNode, serviceNode],
      ),
    )

    const parsed = parseAndroidBinaryXmlStrings(rootManifest)
    expect(parsed.packageName).toBe('app.capgo.proto')
    expect(parsed.versionName).toBe('3.2.1')
    expect(parsed.versionCode).toBe('42')
    expect(parsed.minSdkVersion).toBe('24')
    expect(parsed.targetSdkVersion).toBe('35')
    expect(parsed.permissions).toEqual(['android.permission.READ_MEDIA_VISUAL_USER_SELECTED'])
  })

  it('parses both XML plists and Apple binary bplist00 files', () => {
    const encoder = new TextEncoder()
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>UIBackgroundModes</key>
  <array />
  <key>UIApplicationSupportsIndirectInputEvents</key>
  <true />
  <key>EmptyDict</key>
  <dict />
  <key>CFBundleIdentifier</key>
  <string>app.capgo.iosdemo</string>
  <key>CFBundleShortVersionString</key>
  <string>3.2.1</string>
  <key>CFBundleVersion</key>
  <string>108</string>
  <key>MinimumOSVersion</key>
  <string>15.0</string>
  <key>NSCameraUsageDescription</key>
  <string>Scan QR codes with your camera.</string>
</dict>
</plist>`

    const parsedXml = parseBinaryPlist(encoder.encode(xml))
    expect(parsedXml.UIBackgroundModes).toEqual([])
    expect(parsedXml.UIApplicationSupportsIndirectInputEvents).toBe(true)
    expect(parsedXml.EmptyDict).toEqual({})
    expect(parsedXml.CFBundleIdentifier).toBe('app.capgo.iosdemo')
    expect(parsedXml.CFBundleShortVersionString).toBe('3.2.1')
    expect(parsedXml.NSCameraUsageDescription).toBe('Scan QR codes with your camera.')

    const bplistBytes = buildMinimalBplist00([
      ['CFBundleIdentifier', 'app.capgo.binary'],
      ['CFBundleShortVersionString', '1.9.0'],
      ['MinimumOSVersion', '16.0'],
    ])
    const parsedBinary = parseBinaryPlist(bplistBytes)
    expect(parsedBinary.CFBundleIdentifier).toBe('app.capgo.binary')
    expect(parsedBinary.CFBundleShortVersionString).toBe('1.9.0')
    expect(parsedBinary.MinimumOSVersion).toBe('16.0')
  })

  it('extracts permissions from Android Binary XML (AXML) string pools', () => {
    const axml = buildMinimalAxml(['manifest', 'android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS'])
    const parsed = parseAndroidBinaryXmlStrings(axml)
    expect(parsed.permissions).toEqual(['android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS'])
  })

  it('analyzes a synthetic Android .apk with mixed 16KB/4KB libraries and Capgo plugins', async () => {
    const encoder = new TextEncoder()
    const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest package="app.capgo.sample" android:versionCode="77" android:versionName="4.1.0">
  <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="35" />
  <uses-permission android:name="android.permission.CAMERA" />
  <uses-permission android:name="android.permission.INTERNET" />
</manifest>`
    const apkBytes = createZipArchive([
      { name: 'AndroidManifest.xml', data: encoder.encode(manifest) },
      { name: 'assets/capacitor.config.json', data: encoder.encode('{"appId":"app.capgo.sample"}') },
      { name: 'assets/capacitor.plugins.json', data: encoder.encode('[{"pkg":"@capgo/capacitor-updater"}]') },
      { name: 'lib/arm64-v8a/libok.so', data: buildElf64([16384]) },
      { name: 'lib/x86_64/libbad.so', data: buildElf64([4096]) },
      { name: 'assets/public/main.js', data: new Uint8Array(8192) },
    ])

    const report = await analyzeMobilePackage('release.apk', apkBytes)
    expect(report.format).toBe('apk')
    expect(report.bundleId).toBe('app.capgo.sample')
    expect(report.version).toBe('4.1.0')
    expect(report.buildNumber).toBe('77')
    expect(report.minOsVersion).toBe('API 24')
    expect(report.targetSdkVersion).toBe('API 35')
    expect(report.frameworks).toContain('Capacitor')
    expect(report.capgoPlugins).toContain('@capgo/capacitor-updater')
    expect(report.permissions.map((p) => p.key)).toEqual(['android.permission.CAMERA', 'android.permission.INTERNET'])
    expect(report.elf16KbAudit.applicable).toBe(true)
    expect(report.elf16KbAudit.checkedCount).toBe(2)
    expect(report.elf16KbAudit.passedCount).toBe(1)
    expect(report.elf16KbAudit.failedCount).toBe(1)
    expect(report.elf16KbAudit.allCompliant).toBe(false)
    expect(report.largestFiles[0].name).toBe('assets/public/main.js')
  })

  it('analyzes a synthetic iOS .ipa with binary Info.plist', async () => {
    const bplist = buildMinimalBplist00([
      ['CFBundleIdentifier', 'com.acme.mobile'],
      ['CFBundleDisplayName', 'Acme Mobile'],
      ['CFBundleShortVersionString', '2.0.4'],
      ['CFBundleVersion', '204'],
      ['MinimumOSVersion', '15.0'],
      ['NSCameraUsageDescription', 'Acme Mobile scans QR receipts.'],
    ])
    const ipaBytes = createZipArchive([
      { name: 'Payload/Acme.app/Info.plist', data: bplist },
      { name: 'Payload/Acme.app/Frameworks/Capacitor.framework/Capacitor', data: new Uint8Array(4096) },
    ])

    const report = await analyzeMobilePackage('Acme.ipa', ipaBytes)
    expect(report.format).toBe('ipa')
    expect(report.bundleId).toBe('com.acme.mobile')
    expect(report.appName).toBe('Acme Mobile')
    expect(report.version).toBe('2.0.4')
    expect(report.buildNumber).toBe('204')
    expect(report.minOsVersion).toBe('iOS 15.0')
    expect(report.frameworks).toContain('Capacitor')
    expect(report.permissions).toEqual([{ key: 'NSCameraUsageDescription', description: 'Acme Mobile scans QR receipts.' }])
    expect(report.elf16KbAudit.applicable).toBe(false)
  })
})

describe('iconManifest.ts specs and XML/JSON builders', () => {
  it('exposes complete iOS 18, Android adaptive mipmap, and Capacitor asset specifications', () => {
    expect(IOS_APP_ICON_SPECS.map((s) => s.filename)).toEqual(['AppIcon-1024.png', 'AppIcon-1024-dark.png', 'AppIcon-1024-tinted.png'])
    expect(ANDROID_MIPMAP_SPECS.map((s) => [s.density, s.legacySize])).toEqual([
      ['mdpi', 48],
      ['hdpi', 72],
      ['xhdpi', 96],
      ['xxhdpi', 144],
      ['xxxhdpi', 192],
    ])
    expect(CAPACITOR_ASSET_SPECS.map((s) => s.path)).toEqual([
      'assets/icon-only.png',
      'assets/icon-foreground.png',
      'assets/icon-background.png',
      'assets/splash.png',
      'assets/splash-dark.png',
    ])
  })

  it('builds valid Xcode Contents.json with optional iOS 18 dark & tinted appearances', () => {
    const withVariants = JSON.parse(buildIosContentsJson({ includeDarkTinted: true }))
    expect(withVariants.info).toEqual({ author: 'xcode', version: 1 })
    expect(withVariants.images).toHaveLength(3)
    expect(withVariants.images[1].appearances).toEqual([{ appearance: 'luminosity', value: 'dark' }])
    expect(withVariants.images[2].appearances).toEqual([{ appearance: 'luminosity', value: 'tinted' }])

    const lightOnly = JSON.parse(buildIosContentsJson({ includeDarkTinted: false }))
    expect(lightOnly.images).toHaveLength(1)
    expect(lightOnly.images[0].filename).toBe('AppIcon-1024.png')
  })

  it('builds Android adaptive icon XML with normalized hex colors', () => {
    expect(normalizeHexColor('#0af')).toBe('#00AAFF')
    expect(normalizeHexColor('invalid')).toBe('#0F172A')

    const xml = buildAndroidAdaptiveIconXml('#22d3ee')
    expect(xml.icLauncherXml).toContain('<adaptive-icon')
    expect(xml.icLauncherXml).toContain('@mipmap/ic_launcher_monochrome')
    expect(xml.icLauncherBackgroundXml).toContain('<color name="ic_launcher_background">#22D3EE</color>')
  })
})

describe('safeAreaPresets.ts device presets and code generator', () => {
  it('provides all 6 curated portrait and landscape device presets', () => {
    expect(SAFE_AREA_PRESETS).toHaveLength(6)
    const iphone = getSafeAreaPreset('iphone-16-pro')
    expect(iphone.portrait.insets).toEqual({ top: 59, right: 0, bottom: 34, left: 0 })
    expect(iphone.landscape.insets).toEqual({ top: 0, right: 59, bottom: 21, left: 59 })

    const s25 = getSafeAreaPreset('galaxy-s25-3button')
    expect(s25.portrait.insets.bottom).toBe(48)
  })

  it('generates CSS, Tailwind v4, and Capacitor snippets with custom fallbacks', () => {
    const css = generateSafeAreaCode({ presetId: 'iphone-16-pro', mode: 'css', fallbackTop: 59, fallbackBottom: 34 })
    expect(css.code).toContain('viewport-fit=cover')
    expect(css.code).toContain('env(safe-area-inset-top, 59px)')
    expect(css.code).toContain('env(safe-area-inset-bottom, 34px)')

    const tw = generateSafeAreaCode({ presetId: 'pixel-9-gesture', mode: 'tailwind', fallbackTop: 36, fallbackBottom: 24 })
    expect(tw.code).toContain('@utility pt-safe')
    expect(tw.code).toContain('@capgo/tailwind-capacitor')

    const cap = generateSafeAreaCode({ presetId: 'galaxy-s25-3button', mode: 'capacitor', fallbackTop: 32, fallbackBottom: 48 })
    expect(cap.code).toContain('adjustMarginsForEdgeToEdge')
    expect(cap.code).toContain('SystemBars')
  })
})

describe('permissionsGenerator.ts mobile capability XML builder', () => {
  it('defines all 14 core mobile capabilities with Capgo plugin links', () => {
    expect(MOBILE_CAPABILITIES).toHaveLength(14)
    for (const cap of MOBILE_CAPABILITIES) {
      expect(cap.plugin.slug.length).toBeGreaterThan(0)
      expect(cap.plugin.packageName.startsWith('@capgo/')).toBe(true)
    }
  })

  it('generates escaped Info.plist XML, scoped AndroidManifest XML, warnings, and deduplicated plugins', () => {
    const result = generatePermissionSnippets(['camera', 'bluetooth-le', 'photo-library-read', 'photo-library-write'], 'Acme & Co', {
      NSCameraUsageDescription: 'Scan <QR> & barcodes in Acme & Co.',
    })

    expect(result.infoPlistXml).toContain('<key>NSCameraUsageDescription</key>')
    expect(result.infoPlistXml).toContain('<string>Scan &lt;QR&gt; &amp; barcodes in Acme &amp; Co.</string>')
    expect(result.infoPlistXml).toContain('<key>NSBluetoothAlwaysUsageDescription</key>')
    expect(result.infoPlistXml).toContain('Acme &amp; Co uses Bluetooth')

    expect(result.androidManifestXml).toContain('android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation"')
    expect(result.androidManifestXml).toContain('android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30"')
    expect(result.androidManifestXml).toContain('android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30"')
    expect(result.androidManifestXml).toContain('android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29"')
    expect(result.androidManifestXml).toContain('android.hardware.bluetooth_le')

    // Combining Bluetooth LE with foreground location removes the maxSdkVersion="30" cap on ACCESS_FINE_LOCATION
    const bleWithLocation = generatePermissionSnippets(['bluetooth-le', 'location-when-in-use'], 'Acme & Co')
    expect(bleWithLocation.androidManifestXml).toContain('<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />')
    expect(bleWithLocation.androidManifestXml).not.toContain('android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30"')

    // photo-library-read and photo-library-write share capacitor-photo-library -> deduplicated to 3 plugins
    expect(result.plugins.map((p) => p.slug)).toEqual(['capacitor-camera-preview', 'capacitor-photo-library', 'capacitor-bluetooth-low-energy'])
    expect(result.warnings.length).toBeGreaterThanOrEqual(3)
  })
})
