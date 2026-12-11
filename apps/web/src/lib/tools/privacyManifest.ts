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

export const PRIVACY_API_CATEGORIES: PrivacyApiCategoryDefinition[] = [
  {
    id: 'NSPrivacyAccessedAPICategoryUserDefaults',
    label: 'User Defaults (NSUserDefaults)',
    description: 'Used by Capacitor Preferences, Ionic Storage, WebView state, and most iOS SDKs to store app settings.',
    reasons: [
      { code: 'CA92.1', summary: 'Access info from the same app (read/write app preferences and settings).' },
      { code: '1C8F.1', summary: 'Access info shared across apps, app extensions, and App Clips in the same App Group.' },
      { code: 'C56D.1', summary: 'Third-party SDK accessing UserDefaults strictly on behalf of the host app.' },
      { code: 'AC6B.1', summary: 'Access com.apple.configuration.managed key for Managed App Configuration (MDM).' },
    ],
  },
  {
    id: 'NSPrivacyAccessedAPICategoryFileTimestamp',
    label: 'File Timestamp APIs',
    description: 'Reading file creation or modification dates via stat(), FileManager, or URL resource values.',
    reasons: [
      { code: 'C617.1', summary: 'Access timestamps, size, or metadata of files inside the app, app group, or CloudKit container.' },
      { code: '0A2A.1', summary: 'Third-party SDK providing a wrapper around file timestamp APIs for the app.' },
      { code: '3B52.1', summary: 'Access timestamps of files or directories the user explicitly granted access to (document picker).' },
      { code: 'DDA9.1', summary: 'Display file timestamps directly to the person using the device.' },
    ],
  },
  {
    id: 'NSPrivacyAccessedAPICategorySystemBootTime',
    label: 'System Boot Time APIs',
    description: 'Reading monotonic uptime via systemUptime or mach_absolute_time for timers and performance traces.',
    reasons: [
      { code: '35F9.1', summary: 'Measure elapsed time between events within the app or perform calculations for timers.' },
      { code: '8FFB.1', summary: 'Calculate absolute timestamps for events occurring inside the app (e.g. crash/analytics logs).' },
      { code: '3D61.1', summary: 'Include system boot time in an optional bug report submitted by the user.' },
    ],
  },
  {
    id: 'NSPrivacyAccessedAPICategoryDiskSpace',
    label: 'Disk Space APIs',
    description: 'Checking available storage before writing caches, downloads, OTA bundles, or media files.',
    reasons: [
      { code: 'E174.1', summary: 'Check available disk space before writing files or evicting caches when space is low.' },
      { code: '85F4.1', summary: 'Display disk space information to the person using the device.' },
      { code: '7D9E.1', summary: 'Include disk space information in an optional user-submitted bug report.' },
      { code: 'B728.1', summary: 'Health research app checking available storage for sensor/study data.' },
    ],
  },
  {
    id: 'NSPrivacyAccessedAPICategoryActiveKeyboards',
    label: 'Active Keyboards APIs',
    description: 'Inspecting UITextInputMode.activeInputModes to adapt layouts or input behavior.',
    reasons: [
      { code: '54BD.1', summary: 'Customize the user interface depending on the keyboards currently active.' },
      { code: '3EC4.1', summary: 'Custom keyboard app determining which keyboards are enabled.' },
    ],
  },
]

export const PRIVACY_SDK_PRESETS: PrivacySdkPreset[] = [
  {
    id: 'capacitor-core',
    name: 'Capacitor Core',
    description: 'Base Capacitor iOS runtime + Filesystem & WebView bundle management.',
    tracking: false,
    trackingDomains: [],
    apiReasons: [
      { category: 'NSPrivacyAccessedAPICategoryFileTimestamp', reasons: ['C617.1'] },
      { category: 'NSPrivacyAccessedAPICategoryDiskSpace', reasons: ['E174.1'] },
      { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] },
    ],
    collectedDataTypes: [],
  },
  {
    id: 'capacitor-preferences',
    name: 'Capacitor Preferences',
    description: 'Key-value persistence backed by NSUserDefaults.',
    tracking: false,
    trackingDomains: [],
    apiReasons: [{ category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] }],
    collectedDataTypes: [],
  },
  {
    id: 'firebase',
    name: 'Firebase (Analytics / Crashlytics)',
    description: 'Firebase Core, Analytics, and Crashlytics required reason APIs.',
    tracking: false,
    trackingDomains: [],
    apiReasons: [
      { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] },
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
      {
        type: 'NSPrivacyCollectedDataTypePerformanceData',
        linked: false,
        tracking: false,
        purposes: ['NSPrivacyCollectedDataTypePurposeAnalytics'],
      },
    ],
  },
  {
    id: 'admob',
    name: 'Google AdMob',
    description: 'AdMob ad serving, measurement, and tracking domain declaration.',
    tracking: true,
    trackingDomains: ['googleads.g.doubleclick.net'],
    apiReasons: [
      { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] },
      { category: 'NSPrivacyAccessedAPICategoryFileTimestamp', reasons: ['C617.1'] },
      { category: 'NSPrivacyAccessedAPICategorySystemBootTime', reasons: ['35F9.1'] },
      { category: 'NSPrivacyAccessedAPICategoryDiskSpace', reasons: ['E174.1'] },
    ],
    collectedDataTypes: [
      {
        type: 'NSPrivacyCollectedDataTypeDeviceID',
        linked: false,
        tracking: true,
        purposes: ['NSPrivacyCollectedDataTypePurposeThirdPartyAdvertising'],
      },
    ],
  },
  {
    id: 'stripe',
    name: 'Stripe iOS SDK',
    description: 'Stripe PaymentSheet, fraud detection, and local storage APIs.',
    tracking: false,
    trackingDomains: [],
    apiReasons: [
      { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] },
      { category: 'NSPrivacyAccessedAPICategorySystemBootTime', reasons: ['35F9.1'] },
    ],
    collectedDataTypes: [
      {
        type: 'NSPrivacyCollectedDataTypePaymentInfo',
        linked: true,
        tracking: false,
        purposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
      },
    ],
  },
  {
    id: 'sentry',
    name: 'Sentry Mobile SDK',
    description: 'Crash reporting, file breadcrumbs, and system uptime diagnostics.',
    tracking: false,
    trackingDomains: [],
    apiReasons: [
      { category: 'NSPrivacyAccessedAPICategoryFileTimestamp', reasons: ['C617.1'] },
      { category: 'NSPrivacyAccessedAPICategorySystemBootTime', reasons: ['35F9.1', '8FFB.1'] },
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
  },
  {
    id: 'appsflyer',
    name: 'AppsFlyer Attribution',
    description: 'Install attribution, deep linking, and ATT tracking domain.',
    tracking: true,
    trackingDomains: ['launches.appsflyersdk.com'],
    apiReasons: [
      { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] },
      { category: 'NSPrivacyAccessedAPICategoryFileTimestamp', reasons: ['C617.1'] },
      { category: 'NSPrivacyAccessedAPICategorySystemBootTime', reasons: ['35F9.1'] },
      { category: 'NSPrivacyAccessedAPICategoryDiskSpace', reasons: ['E174.1'] },
    ],
    collectedDataTypes: [
      {
        type: 'NSPrivacyCollectedDataTypeDeviceID',
        linked: false,
        tracking: true,
        purposes: ['NSPrivacyCollectedDataTypePurposeAnalytics', 'NSPrivacyCollectedDataTypePurposeThirdPartyAdvertising'],
      },
    ],
  },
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

  const parsed = parsePlistXml(xml)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, errors: ['Top-level plist entry must be a <dict> element.'], warnings, summary: emptySummary }
  }

  const dict = parsed as Record<string, unknown>

  const requiredKeys = ['NSPrivacyTracking', 'NSPrivacyTrackingDomains', 'NSPrivacyCollectedDataTypes', 'NSPrivacyAccessedAPITypes'] as const

  for (const key of requiredKeys) {
    if (!(key in dict)) {
      errors.push(`Missing required top-level key "${key}".`)
    }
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
