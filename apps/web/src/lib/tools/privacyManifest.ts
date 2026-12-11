// Pure-TS Apple PrivacyInfo.xcprivacy generator & validator with official Required Reason API catalog and SDK presets.

import { parsePlistXml } from './mobileprovision'

export type PrivacyApiCategoryId =
  | 'NSPrivacyAccessedAPICategoryUserDefaults'
  | 'NSPrivacyAccessedAPICategoryFileTimestamp'
  | 'NSPrivacyAccessedAPICategorySystemBootTime'
  | 'NSPrivacyAccessedAPICategoryDiskSpace'
  | 'NSPrivacyAccessedAPICategoryActiveKeyboards'

export interface PrivacyApiReasonOption {
  code: string
  summary: string
}

export interface PrivacyApiCategoryDefinition {
  id: PrivacyApiCategoryId
  label: string
  description: string
  reasons: PrivacyApiReasonOption[]
}

export interface PrivacyCollectedDataType {
  type: string
  linked: boolean
  tracking: boolean
  purposes: string[]
}

export interface PrivacySdkPreset {
  id: string
  name: string
  description: string
  tracking: boolean
  trackingDomains: string[]
  apiReasons: Array<{
    category: PrivacyApiCategoryId
    reasons: string[]
  }>
  collectedDataTypes: PrivacyCollectedDataType[]
}

export interface PrivacyManifestOptions {
  tracking: boolean
  trackingDomains: string[]
  accessedApiTypes: Array<{
    category: string
    reasons: string[]
  }>
  collectedDataTypes?: PrivacyCollectedDataType[]
}

export interface PrivacyManifestValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  summary: {
    tracking: boolean | null
    trackingDomainsCount: number
    apiCategoriesCount: number
    collectedDataTypesCount: number
  }
}

const defineApiCategory = (
  id: PrivacyApiCategoryId,
  label: string,
  description: string,
  reasons: ReadonlyArray<readonly [code: string, summary: string]>,
): PrivacyApiCategoryDefinition => ({
  id,
  label,
  description,
  reasons: reasons.map(([code, summary]) => ({ code, summary })),
})

const apiReason = (category: PrivacyApiCategoryId, ...reasons: string[]) => ({ category, reasons })
const collectedData = (type: string, linked: boolean, tracking: boolean, ...purposes: string[]): PrivacyCollectedDataType => ({
  type,
  linked,
  tracking,
  purposes,
})
const definePreset = (
  id: string,
  name: string,
  description: string,
  apiReasons: PrivacySdkPreset['apiReasons'],
  collectedDataTypes: PrivacyCollectedDataType[] = [],
  tracking = false,
  trackingDomains: string[] = [],
): PrivacySdkPreset => ({
  id,
  name,
  description,
  tracking,
  trackingDomains,
  apiReasons,
  collectedDataTypes,
})

const STANDARD_FOUR_API_REASONS: PrivacySdkPreset['apiReasons'] = [
  apiReason('NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1'),
  apiReason('NSPrivacyAccessedAPICategoryFileTimestamp', 'C617.1'),
  apiReason('NSPrivacyAccessedAPICategorySystemBootTime', '35F9.1'),
  apiReason('NSPrivacyAccessedAPICategoryDiskSpace', 'E174.1'),
]

export const PRIVACY_API_CATEGORIES: PrivacyApiCategoryDefinition[] = [
  defineApiCategory(
    'NSPrivacyAccessedAPICategoryUserDefaults',
    'User Defaults (NSUserDefaults)',
    'Used by Capacitor Preferences, Ionic Storage, WebView state, and most iOS SDKs to store app settings.',
    [
      ['CA92.1', 'Access info from the same app (read/write app preferences and settings).'],
      ['1C8F.1', 'Access info shared across apps, app extensions, and App Clips in the same App Group.'],
      ['C56D.1', 'Third-party SDK accessing UserDefaults strictly on behalf of the host app.'],
      ['AC6B.1', 'Access com.apple.configuration.managed key for Managed App Configuration (MDM).'],
    ],
  ),
  defineApiCategory(
    'NSPrivacyAccessedAPICategoryFileTimestamp',
    'File Timestamp APIs',
    'Reading file creation or modification dates via stat(), FileManager, or URL resource values.',
    [
      ['C617.1', 'Access timestamps, size, or metadata of files inside the app, app group, or CloudKit container.'],
      ['0A2A.1', 'Third-party SDK providing a wrapper around file timestamp APIs for the app.'],
      ['3B52.1', 'Access timestamps of files or directories the user explicitly granted access to (document picker).'],
      ['DDA9.1', 'Display file timestamps directly to the person using the device.'],
    ],
  ),
  defineApiCategory(
    'NSPrivacyAccessedAPICategorySystemBootTime',
    'System Boot Time APIs',
    'Reading monotonic uptime via systemUptime or mach_absolute_time for timers and performance traces.',
    [
      ['35F9.1', 'Measure elapsed time between events within the app or perform calculations for timers.'],
      ['8FFB.1', 'Calculate absolute timestamps for events occurring inside the app (e.g. crash/analytics logs).'],
      ['3D61.1', 'Include system boot time in an optional bug report submitted by the user.'],
    ],
  ),
  defineApiCategory('NSPrivacyAccessedAPICategoryDiskSpace', 'Disk Space APIs', 'Checking available storage before writing caches, downloads, OTA bundles, or media files.', [
    ['E174.1', 'Check available disk space before writing files or evicting caches when space is low.'],
    ['85F4.1', 'Display disk space information to the person using the device.'],
    ['7D9E.1', 'Include disk space information in an optional user-submitted bug report.'],
    ['B728.1', 'Health research app checking available storage for sensor/study data.'],
  ]),
  defineApiCategory('NSPrivacyAccessedAPICategoryActiveKeyboards', 'Active Keyboards APIs', 'Inspecting UITextInputMode.activeInputModes to adapt layouts or input behavior.', [
    ['54BD.1', 'Customize the user interface depending on the keyboards currently active.'],
    ['3EC4.1', 'Custom keyboard app determining which keyboards are enabled.'],
  ]),
]

export const PRIVACY_SDK_PRESETS: PrivacySdkPreset[] = [
  definePreset('capacitor-core', 'Capacitor Core', 'Base Capacitor iOS runtime + Filesystem & WebView bundle management.', [
    apiReason('NSPrivacyAccessedAPICategoryFileTimestamp', 'C617.1'),
    apiReason('NSPrivacyAccessedAPICategoryDiskSpace', 'E174.1'),
    apiReason('NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1'),
  ]),
  definePreset('capacitor-preferences', 'Capacitor Preferences', 'Key-value persistence backed by NSUserDefaults.', [
    apiReason('NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1'),
  ]),
  definePreset('firebase', 'Firebase (Analytics / Crashlytics)', 'Firebase Core, Analytics, and Crashlytics required reason APIs.', STANDARD_FOUR_API_REASONS, [
    collectedData('NSPrivacyCollectedDataTypeCrashData', false, false, 'NSPrivacyCollectedDataTypePurposeAppFunctionality'),
    collectedData('NSPrivacyCollectedDataTypePerformanceData', false, false, 'NSPrivacyCollectedDataTypePurposeAnalytics'),
  ]),
  definePreset(
    'admob',
    'Google AdMob',
    'AdMob ad serving, measurement, and tracking domain declaration.',
    STANDARD_FOUR_API_REASONS,
    [collectedData('NSPrivacyCollectedDataTypeDeviceID', false, true, 'NSPrivacyCollectedDataTypePurposeThirdPartyAdvertising')],
    true,
    ['googleads.g.doubleclick.net'],
  ),
  definePreset(
    'stripe',
    'Stripe iOS SDK',
    'Stripe PaymentSheet, fraud detection, and local storage APIs.',
    [apiReason('NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1'), apiReason('NSPrivacyAccessedAPICategorySystemBootTime', '35F9.1')],
    [collectedData('NSPrivacyCollectedDataTypePaymentInfo', true, false, 'NSPrivacyCollectedDataTypePurposeAppFunctionality')],
  ),
  definePreset(
    'sentry',
    'Sentry Mobile SDK',
    'Crash reporting, file breadcrumbs, and system uptime diagnostics.',
    [
      apiReason('NSPrivacyAccessedAPICategoryFileTimestamp', 'C617.1'),
      apiReason('NSPrivacyAccessedAPICategorySystemBootTime', '35F9.1', '8FFB.1'),
      apiReason('NSPrivacyAccessedAPICategoryDiskSpace', 'E174.1'),
    ],
    [collectedData('NSPrivacyCollectedDataTypeCrashData', false, false, 'NSPrivacyCollectedDataTypePurposeAppFunctionality')],
  ),
  definePreset(
    'appsflyer',
    'AppsFlyer Attribution',
    'Install attribution, deep linking, and ATT tracking domain.',
    STANDARD_FOUR_API_REASONS,
    [collectedData('NSPrivacyCollectedDataTypeDeviceID', false, true, 'NSPrivacyCollectedDataTypePurposeAnalytics', 'NSPrivacyCollectedDataTypePurposeThirdPartyAdvertising')],
    true,
    ['launches.appsflyersdk.com'],
  ),
]

const VALID_CATEGORY_REASON_MAP = new Map<string, Set<string>>(PRIVACY_API_CATEGORIES.map((category) => [category.id, new Set(category.reasons.map((r) => r.code))]))

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

export function generatePrivacyManifestXml(options: PrivacyManifestOptions): string {
  const domains = Array.from(new Set(options.trackingDomains.map((d) => d.trim()).filter(Boolean)))

  // Merge duplicate categories while preserving unique reason codes
  const mergedApiMap = new Map<string, Set<string>>()
  for (const entry of options.accessedApiTypes) {
    const category = entry.category.trim()
    if (!category) continue
    const cleanReasons = entry.reasons.map((r) => r.trim()).filter(Boolean)
    if (cleanReasons.length === 0) continue
    const set = mergedApiMap.get(category) ?? new Set<string>()
    for (const reason of cleanReasons) set.add(reason)
    mergedApiMap.set(category, set)
  }

  const collectedDataTypes = options.collectedDataTypes ?? []

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '\t<key>NSPrivacyTracking</key>',
    `\t<${options.tracking ? 'true' : 'false'}/>`,
    '\t<key>NSPrivacyTrackingDomains</key>',
  ]

  if (domains.length === 0) {
    lines.push('\t<array/>')
  } else {
    lines.push('\t<array>')
    for (const domain of domains) {
      lines.push(`\t\t<string>${escapeXml(domain)}</string>`)
    }
    lines.push('\t</array>')
  }

  lines.push('\t<key>NSPrivacyCollectedDataTypes</key>')
  if (collectedDataTypes.length === 0) {
    lines.push('\t<array/>')
  } else {
    lines.push('\t<array>')
    for (const item of collectedDataTypes) {
      lines.push('\t\t<dict>')
      lines.push('\t\t\t<key>NSPrivacyCollectedDataType</key>')
      lines.push(`\t\t\t<string>${escapeXml(item.type)}</string>`)
      lines.push('\t\t\t<key>NSPrivacyCollectedDataTypeLinked</key>')
      lines.push(`\t\t\t<${item.linked ? 'true' : 'false'}/>`)
      lines.push('\t\t\t<key>NSPrivacyCollectedDataTypeTracking</key>')
      lines.push(`\t\t\t<${item.tracking ? 'true' : 'false'}/>`)
      lines.push('\t\t\t<key>NSPrivacyCollectedDataTypePurposes</key>')
      if (item.purposes.length === 0) {
        lines.push('\t\t\t<array/>')
      } else {
        lines.push('\t\t\t<array>')
        for (const purpose of item.purposes) {
          lines.push(`\t\t\t\t<string>${escapeXml(purpose)}</string>`)
        }
        lines.push('\t\t\t</array>')
      }
      lines.push('\t\t</dict>')
    }
    lines.push('\t</array>')
  }

  lines.push('\t<key>NSPrivacyAccessedAPITypes</key>')
  if (mergedApiMap.size === 0) {
    lines.push('\t<array/>')
  } else {
    lines.push('\t<array>')
    for (const [category, reasonsSet] of mergedApiMap) {
      lines.push('\t\t<dict>')
      lines.push('\t\t\t<key>NSPrivacyAccessedAPIType</key>')
      lines.push(`\t\t\t<string>${escapeXml(category)}</string>`)
      lines.push('\t\t\t<key>NSPrivacyAccessedAPITypeReasons</key>')
      lines.push('\t\t\t<array>')
      for (const reason of reasonsSet) {
        lines.push(`\t\t\t\t<string>${escapeXml(reason)}</string>`)
      }
      lines.push('\t\t\t</array>')
      lines.push('\t\t</dict>')
    }
    lines.push('\t</array>')
  }

  lines.push('</dict>')
  lines.push('</plist>')

  return lines.join('\n')
}

function validatePlistXmlWellFormed(xml: string): string | null {
  const withoutProlog = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .trim()

  const tagRegex = /<\/?([A-Za-z_][\w.-]*)(?:\s+[^<>]*?)?(\/?)>/g
  const stack: string[] = []
  let rootClosed = false
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tagRegex.exec(withoutProlog)) !== null) {
    const between = withoutProlog.slice(lastIndex, match.index)
    if (between.includes('<') || between.includes('>')) {
      return 'Malformed XML: unexpected angle bracket outside a valid tag.'
    }
    if (rootClosed && between.trim()) {
      return 'Malformed XML: unexpected content after the closing </plist> tag.'
    }
    lastIndex = tagRegex.lastIndex

    const fullTag = match[0]
    const tagName = match[1]
    const isSelfClosing = match[2] === '/'
    const isClosing = fullTag.startsWith('</')

    if (rootClosed) {
      return `Malformed XML: unexpected <${tagName}> tag after root element closed.`
    }

    if (isClosing) {
      const openTag = stack.pop()
      if (openTag !== tagName) {
        return openTag ? `Malformed XML: expected </${openTag}> before </${tagName}>.` : `Malformed XML: unexpected closing </${tagName}> tag without a matching opening tag.`
      }
      if (stack.length === 0) {
        rootClosed = true
      }
    } else if (!isSelfClosing) {
      stack.push(tagName)
    }
  }

  const trailing = withoutProlog.slice(lastIndex)
  if (trailing.includes('<') || trailing.includes('>') || (rootClosed && trailing.trim())) {
    return 'Malformed XML: trailing unclosed markup or text after </plist>.'
  }
  if (stack.length > 0) {
    return `Malformed XML: unclosed <${stack[stack.length - 1]}> tag.`
  }
  if (!rootClosed) {
    return 'Malformed XML: missing root <plist> element.'
  }
  return null
}

export function validatePrivacyManifestXml(xml: string): PrivacyManifestValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  const emptySummary = {
    tracking: null as boolean | null,
    trackingDomainsCount: 0,
    apiCategoriesCount: 0,
    collectedDataTypesCount: 0,
  }

  if (!xml || !xml.trim()) {
    return { valid: false, errors: ['PrivacyInfo.xcprivacy XML is empty.'], warnings, summary: emptySummary }
  }

  if (!xml.includes('<plist') || !xml.includes('</plist>')) {
    return { valid: false, errors: ['Missing <plist>...</plist> root wrapper.'], warnings, summary: emptySummary }
  }

  const xmlError = validatePlistXmlWellFormed(xml)
  if (xmlError) {
    return { valid: false, errors: [xmlError], warnings, summary: emptySummary }
  }

  const parsed = parsePlistXml(xml)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, errors: ['Top-level plist entry must be a <dict> element.'], warnings, summary: emptySummary }
  }

  const dict = parsed as Record<string, unknown>

  const knownKeys = ['NSPrivacyTracking', 'NSPrivacyTrackingDomains', 'NSPrivacyCollectedDataTypes', 'NSPrivacyAccessedAPITypes'] as const
  if (!knownKeys.some((key) => key in dict)) {
    errors.push('Manifest does not declare any Apple privacy keys (NSPrivacyAccessedAPITypes, NSPrivacyTracking, NSPrivacyTrackingDomains, or NSPrivacyCollectedDataTypes).')
  }

  let tracking: boolean | null = null
  if ('NSPrivacyTracking' in dict) {
    if (typeof dict.NSPrivacyTracking !== 'boolean') {
      errors.push('"NSPrivacyTracking" must be a boolean (<true/> or <false/>).')
    } else {
      tracking = dict.NSPrivacyTracking
    }
  }

  let trackingDomainsCount = 0
  if ('NSPrivacyTrackingDomains' in dict) {
    if (!Array.isArray(dict.NSPrivacyTrackingDomains)) {
      errors.push('"NSPrivacyTrackingDomains" must be an <array> of domain strings.')
    } else {
      trackingDomainsCount = dict.NSPrivacyTrackingDomains.length
      for (const domain of dict.NSPrivacyTrackingDomains) {
        if (typeof domain !== 'string' || !domain.trim()) {
          errors.push('Every entry in "NSPrivacyTrackingDomains" must be a non-empty string.')
        } else if (/^https?:\/\//i.test(domain.trim())) {
          warnings.push(`Tracking domain "${domain}" should be a bare hostname without "https://".`)
        }
      }
      if (tracking === true && trackingDomainsCount === 0) {
        warnings.push('"NSPrivacyTracking" is true, but "NSPrivacyTrackingDomains" is empty. Add any domains used for ATT tracking.')
      }
    }
  }

  let collectedDataTypesCount = 0
  if ('NSPrivacyCollectedDataTypes' in dict) {
    if (!Array.isArray(dict.NSPrivacyCollectedDataTypes)) {
      errors.push('"NSPrivacyCollectedDataTypes" must be an <array>.')
    } else {
      collectedDataTypesCount = dict.NSPrivacyCollectedDataTypes.length
      for (let i = 0; i < dict.NSPrivacyCollectedDataTypes.length; i += 1) {
        const entry = dict.NSPrivacyCollectedDataTypes[i]
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          errors.push(`NSPrivacyCollectedDataTypes[${i}] must be a <dict>.`)
          continue
        }
        const item = entry as Record<string, unknown>
        if (typeof item.NSPrivacyCollectedDataType !== 'string' || !item.NSPrivacyCollectedDataType) {
          errors.push(`NSPrivacyCollectedDataTypes[${i}] is missing "NSPrivacyCollectedDataType".`)
        }
        if (typeof item.NSPrivacyCollectedDataTypeLinked !== 'boolean') {
          errors.push(`NSPrivacyCollectedDataTypes[${i}] must declare boolean "NSPrivacyCollectedDataTypeLinked".`)
        }
        if (typeof item.NSPrivacyCollectedDataTypeTracking !== 'boolean') {
          errors.push(`NSPrivacyCollectedDataTypes[${i}] must declare boolean "NSPrivacyCollectedDataTypeTracking".`)
        }
        if (!Array.isArray(item.NSPrivacyCollectedDataTypePurposes)) {
          errors.push(`NSPrivacyCollectedDataTypes[${i}] must declare array "NSPrivacyCollectedDataTypePurposes".`)
        }
      }
    }
  }

  let apiCategoriesCount = 0
  if ('NSPrivacyAccessedAPITypes' in dict) {
    if (!Array.isArray(dict.NSPrivacyAccessedAPITypes)) {
      errors.push('"NSPrivacyAccessedAPITypes" must be an <array>.')
    } else {
      apiCategoriesCount = dict.NSPrivacyAccessedAPITypes.length
      for (let i = 0; i < dict.NSPrivacyAccessedAPITypes.length; i += 1) {
        const entry = dict.NSPrivacyAccessedAPITypes[i]
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          errors.push(`NSPrivacyAccessedAPITypes[${i}] must be a <dict>.`)
          continue
        }
        const item = entry as Record<string, unknown>
        const apiType = typeof item.NSPrivacyAccessedAPIType === 'string' ? item.NSPrivacyAccessedAPIType.trim() : ''
        const reasons = item.NSPrivacyAccessedAPITypeReasons

        if (!apiType) {
          errors.push(`NSPrivacyAccessedAPITypes[${i}] is missing "NSPrivacyAccessedAPIType".`)
          continue
        }

        const validReasons = VALID_CATEGORY_REASON_MAP.get(apiType)
        if (!validReasons) {
          errors.push(`Unknown Required Reason API category "${apiType}" at index ${i}.`)
        }

        if (!Array.isArray(reasons) || reasons.length === 0) {
          errors.push(`"${apiType}" must include at least one reason code in "NSPrivacyAccessedAPITypeReasons".`)
        } else if (validReasons) {
          for (const code of reasons) {
            if (typeof code !== 'string' || !validReasons.has(code.trim())) {
              errors.push(`Invalid reason code "${String(code)}" for category "${apiType}".`)
            }
          }
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      tracking,
      trackingDomainsCount,
      apiCategoriesCount,
      collectedDataTypesCount,
    },
  }
}
