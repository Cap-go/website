// Pure-TS Universal Links (Apple AASA) and Android App Links (assetlinks.json) generator & validator.

export interface BuildAasaInput {
  teamId: string
  bundleId: string
  paths: string[]
  includeAppClips?: boolean
  appClipBundleId?: string
  includeWebCredentials?: boolean
}

export interface BuildAssetLinksInput {
  packageName: string
  sha256Fingerprints: string[]
}

export interface AasaValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  parsed?: unknown
  appIds: string[]
}

export interface AssetLinksValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  parsed?: unknown
  packages: string[]
}

export interface NativeDeepLinkSnippetsInput {
  domain: string
  scheme: string
  bundleId: string
  packageName: string
}

export interface NativeDeepLinkSnippets {
  iosEntitlements: string
  androidManifest: string
}

const SHA256_FINGERPRINT_REGEX = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/
const APPLE_APP_ID_REGEX = /^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/
const ANDROID_PACKAGE_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/
const MAX_AASA_BYTES = 128 * 1024

export function normalizeSha256Fingerprint(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '')
  if (SHA256_FINGERPRINT_REGEX.test(cleaned)) {
    return cleaned
  }
  // Support unseparated 64-hex string as convenience
  if (/^[0-9A-F]{64}$/.test(cleaned)) {
    return cleaned.match(/.{1,2}/g)?.join(':') ?? cleaned
  }
  return cleaned
}

export function buildAasaJson(input: BuildAasaInput): string {
  const teamId = input.teamId.trim().toUpperCase()
  const bundleId = input.bundleId.trim()
  if (!teamId) throw new Error('Enter your 10-character Apple Team ID.')
  if (!bundleId) throw new Error('Enter your iOS Bundle ID (for example com.example.app).')

  const appId = `${teamId}.${bundleId}`
  const rawPaths = input.paths.map((p) => p.trim()).filter(Boolean)
  const paths = rawPaths.length > 0 ? rawPaths : ['*']

  const components = paths.map((entry) => {
    const excludeMatch = /^NOT\s+(.+)$/i.exec(entry)
    if (excludeMatch) {
      return {
        '/': excludeMatch[1].trim(),
        exclude: true,
      }
    }
    return {
      '/': entry,
    }
  })

  const document: Record<string, unknown> = {
    applinks: {
      apps: [],
      details: [
        {
          appID: appId,
          appIDs: [appId],
          paths,
          components,
        },
      ],
    },
  }

  if (input.includeWebCredentials) {
    document.webcredentials = {
      apps: [appId],
    }
  }

  if (input.includeAppClips) {
    const clipBundleId = (input.appClipBundleId || `${bundleId}.Clip`).trim()
    document.appclips = {
      apps: [`${teamId}.${clipBundleId}`],
    }
  }

  return JSON.stringify(document, null, 2)
}

export function buildAssetLinksJson(input: BuildAssetLinksInput): string {
  const packageName = input.packageName.trim()
  if (!packageName) {
    throw new Error('Enter your Android package name (for example com.example.app).')
  }
  if (!ANDROID_PACKAGE_REGEX.test(packageName)) {
    throw new Error('Android package name must use reverse-DNS format (for example com.example.app).')
  }

  const fingerprints = input.sha256Fingerprints.map((fp) => normalizeSha256Fingerprint(fp)).filter(Boolean)

  if (fingerprints.length === 0) {
    throw new Error('Provide at least one SHA-256 certificate fingerprint.')
  }

  for (const fp of fingerprints) {
    if (!SHA256_FINGERPRINT_REGEX.test(fp)) {
      throw new Error(`Invalid SHA-256 fingerprint "${fp}". Expected 32 colon-separated hex pairs (AA:BB:...).`)
    }
  }

  const uniqueFingerprints = Array.from(new Set(fingerprints))

  const payload = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageName,
        sha256_cert_fingerprints: uniqueFingerprints,
      },
    },
  ]

  return JSON.stringify(payload, null, 2)
}

export function validateAasaContent(rawText: string): AasaValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  const appIds = new Set<string>()

  if (!rawText || !rawText.trim()) {
    return { valid: false, errors: ['AASA JSON content is empty.'], warnings, appIds: [] }
  }

  const byteSize = new TextEncoder().encode(rawText).byteLength
  if (byteSize > MAX_AASA_BYTES) {
    errors.push(`AASA file is ${Math.ceil(byteSize / 1024)} KB, which exceeds Apple's 128 KB uncompressed size limit.`)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch (error) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${error instanceof Error ? error.message : 'could not parse JSON'}.`],
      warnings,
      appIds: [],
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: ['AASA root value must be a JSON object.'],
      warnings,
      parsed,
      appIds: [],
    }
  }

  const root = parsed as Record<string, unknown>
  const knownSections = ['applinks', 'webcredentials', 'appclips', 'activitycontinuation']
  const presentSections = knownSections.filter((section) => section in root)
  if (presentSections.length === 0) {
    errors.push('Missing top-level Apple section ("applinks", "webcredentials", "appclips", or "activitycontinuation").')
  }

  if ('applinks' in root) {
    const applinks = root.applinks
    if (!applinks || typeof applinks !== 'object' || Array.isArray(applinks)) {
      errors.push('"applinks" must be a JSON object.')
    } else {
      const applinksObj = applinks as Record<string, unknown>
      if ('apps' in applinksObj && (!Array.isArray(applinksObj.apps) || applinksObj.apps.length > 0)) {
        warnings.push('"applinks.apps" should be an empty array [] (or omitted on iOS 13+).')
      }

      if (!Array.isArray(applinksObj.details) || applinksObj.details.length === 0) {
        errors.push('"applinks.details" must be a non-empty array of app link detail objects.')
      } else {
        for (let index = 0; index < applinksObj.details.length; index += 1) {
          const detail = applinksObj.details[index]
          if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
            errors.push(`applinks.details[${index}] must be an object.`)
            continue
          }
          const entry = detail as Record<string, unknown>
          const entryIds: string[] = []
          if (typeof entry.appID === 'string' && entry.appID.trim()) {
            entryIds.push(entry.appID.trim())
          }
          if (Array.isArray(entry.appIDs)) {
            for (const id of entry.appIDs) {
              if (typeof id === 'string' && id.trim()) entryIds.push(id.trim())
            }
          }

          if (entryIds.length === 0) {
            errors.push(`applinks.details[${index}] is missing "appIDs" (or legacy "appID").`)
          } else {
            for (const id of entryIds) {
              appIds.add(id)
              if (!APPLE_APP_ID_REGEX.test(id)) {
                warnings.push(`App ID "${id}" does not match the standard 10-character TEAMID.com.example.app format.`)
              }
            }
          }

          const hasComponents = Array.isArray(entry.components) && entry.components.length > 0
          const hasPaths = Array.isArray(entry.paths) && entry.paths.length > 0
          if (!hasComponents && !hasPaths) {
            errors.push(`applinks.details[${index}] must include "components" (iOS 13+) or "paths" (legacy).`)
          } else if (!hasComponents && hasPaths) {
            warnings.push(`applinks.details[${index}] uses legacy "paths" without modern "components" rules.`)
          }
        }
      }
    }
  }

  for (const section of ['webcredentials', 'appclips', 'activitycontinuation'] as const) {
    if (!(section in root)) continue
    const block = root[section]
    if (!block || typeof block !== 'object' || Array.isArray(block)) {
      errors.push(`"${section}" must be a JSON object with an "apps" array.`)
      continue
    }
    const apps = (block as Record<string, unknown>).apps
    if (!Array.isArray(apps)) {
      errors.push(`"${section}.apps" must be an array of "<TeamID>.<BundleID>" strings.`)
    } else {
      for (const id of apps) {
        if (typeof id === 'string' && id.trim()) appIds.add(id.trim())
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    parsed,
    appIds: Array.from(appIds),
  }
}

export function validateAssetLinksContent(rawText: string): AssetLinksValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  const packages = new Set<string>()

  if (!rawText || !rawText.trim()) {
    return { valid: false, errors: ['assetlinks.json content is empty.'], warnings, packages: [] }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch (error) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${error instanceof Error ? error.message : 'could not parse JSON'}.`],
      warnings,
      packages: [],
    }
  }

  if (!Array.isArray(parsed)) {
    return {
      valid: false,
      errors: ['assetlinks.json root value must be a JSON array of statement objects.'],
      warnings,
      parsed,
      packages: [],
    }
  }

  if (parsed.length === 0) {
    errors.push('assetlinks.json array is empty; add at least one Android app statement.')
  }

  let hasHandleAllUrls = false

  for (let index = 0; index < parsed.length; index += 1) {
    const item = parsed[index]
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`Statement [${index}] must be a JSON object.`)
      continue
    }

    const statement = item as Record<string, unknown>
    const relations = statement.relation
    if (!Array.isArray(relations) || relations.length === 0) {
      errors.push(`Statement [${index}] must have a non-empty "relation" array.`)
    } else if (relations.includes('delegate_permission/common.handle_all_urls')) {
      hasHandleAllUrls = true
    }

    const target = statement.target
    if (!target || typeof target !== 'object' || Array.isArray(target)) {
      errors.push(`Statement [${index}] is missing a "target" object.`)
      continue
    }

    const targetObj = target as Record<string, unknown>
    if (targetObj.namespace !== 'android_app') {
      warnings.push(`Statement [${index}] target.namespace is "${String(targetObj.namespace ?? '')}" (expected "android_app" for Android App Links).`)
      continue
    }

    const packageName = typeof targetObj.package_name === 'string' ? targetObj.package_name.trim() : ''
    if (!packageName) {
      errors.push(`Statement [${index}] is missing "target.package_name".`)
    } else {
      packages.add(packageName)
      if (!ANDROID_PACKAGE_REGEX.test(packageName)) {
        warnings.push(`Statement [${index}] package_name "${packageName}" does not look like a standard Android package name.`)
      }
    }

    const fingerprints = targetObj.sha256_cert_fingerprints
    if (!Array.isArray(fingerprints) || fingerprints.length === 0) {
      errors.push(`Statement [${index}] must include at least one entry in "target.sha256_cert_fingerprints".`)
    } else {
      for (const fp of fingerprints) {
        if (typeof fp !== 'string' || !SHA256_FINGERPRINT_REGEX.test(fp.trim())) {
          errors.push(`Statement [${index}] contains an invalid SHA-256 fingerprint "${String(fp)}". Expected 32 colon-separated hex bytes.`)
        } else if (fp !== fp.toUpperCase()) {
          warnings.push(`Statement [${index}] fingerprint "${fp.slice(0, 14)}..." uses lowercase hex; Google recommends uppercase colon-separated hex.`)
        }
      }
    }
  }

  if (parsed.length > 0 && !hasHandleAllUrls) {
    warnings.push('No statement declares "delegate_permission/common.handle_all_urls", which is required for Android App Links.')
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    parsed,
    packages: Array.from(packages),
  }
}

export function buildNativeDeepLinkSnippets(input: NativeDeepLinkSnippetsInput): NativeDeepLinkSnippets {
  const cleanDomain =
    input.domain
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '') || 'app.example.com'
  const cleanScheme = input.scheme.trim().replace(/:\/\/.*$/, '') || 'myapp'
  const bundleId = input.bundleId.trim() || 'com.example.app'
  const packageName = input.packageName.trim() || 'com.example.app'

  const iosEntitlements = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- ios/App/App/App.entitlements (${bundleId}) -->
<plist version="1.0">
<dict>
  <key>com.apple.developer.associated-domains</key>
  <array>
    <string>applinks:${cleanDomain}</string>
    <string>webcredentials:${cleanDomain}</string>
  </array>
</dict>
</plist>`

  const androidManifest = `<!-- android/app/src/main/AndroidManifest.xml (${packageName}) -->
<activity android:name=".MainActivity" android:exported="true" android:launchMode="singleTask">
  <!-- Verified HTTPS Android App Links -->
  <intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https" android:host="${cleanDomain}" />
  </intent-filter>

  <!-- Custom URL scheme fallback (${cleanScheme}://) -->
  <intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="${cleanScheme}" />
  </intent-filter>
</activity>`

  return {
    iosEntitlements,
    androidManifest,
  }
}
