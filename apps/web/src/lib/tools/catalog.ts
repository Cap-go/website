export type ToolCategory = 'signing' | 'deep-links' | 'store-assets' | 'diagnostics'

export type ToolSlug =
  | 'ios-certificate-generator'
  | 'ios-udid-finder'
  | 'android-keystore-generator'
  | 'ios-provisioning-profile-inspector'
  | 'p12-certificate-converter'
  | 'android-sha256-fingerprint-extractor'
  | 'deep-link-validator'
  | 'ios-privacy-manifest-generator'
  | 'app-icon-splash-generator'
  | 'ipa-apk-analyzer'
  | 'mobile-safe-area-simulator'
  | 'app-store-screenshot-generator'
  | 'mobile-permissions-generator'

export interface ToolCatalogItem {
  slug: ToolSlug
  name: string
  summary: string
  href: `tools/${ToolSlug}`
  eyebrow: string
  category: ToolCategory
}

type ToolCatalogTuple = readonly [slug: ToolSlug, category: ToolCategory, eyebrow: string, name: string, summary: string]

const toolCatalogRows: readonly ToolCatalogTuple[] = [
  [
    'ios-certificate-generator',
    'signing',
    'CSR + private key',
    'iOS Certificate Generator',
    'Create an iOS distribution or development certificate without a Mac: get an Apple-ready CSR and private key, then a .p12 for signing.',
  ],
  [
    'ios-udid-finder',
    'signing',
    'Profile service',
    'UDID Finder',
    'Free UDID lookup for iPhone and iPad in Safari. Get your UDID without a Mac or iTunes, plus model, serial, and iOS version.',
  ],
  [
    'android-keystore-generator',
    'signing',
    'PKCS#12 keystore',
    'Android Keystore Generator',
    'Generate an Android keystore online without Android Studio: a PKCS#12 release key with SHA-1 and SHA-256 fingerprints for Google Play.',
  ],
  [
    'ios-provisioning-profile-inspector',
    'signing',
    'Provisioning & match',
    'iOS Provisioning Profile Inspector',
    'Decode .mobileprovision files locally in your browser: view Bundle ID, Team ID, entitlements, expiry, UDIDs, and match against a .cer or .p12.',
  ],
  [
    'p12-certificate-converter',
    'signing',
    'PKCS#12 & CI Base64',
    '.p12 Certificate Converter & Validator',
    'Convert Apple .cer and .key files into a .p12, inspect expiry and fingerprints, fix OpenSSL 3 legacy errors, and export Base64 for CI.',
  ],
  [
    'android-sha256-fingerprint-extractor',
    'signing',
    'Firebase & Social Login',
    'Android SHA-1, SHA-256 & Key Hash Extractor',
    'Extract SHA-1, SHA-256, and Facebook Base64 key hashes from an Android .p12 keystore, PEM certificate, or signed APK/AAB without keytool.',
  ],
  [
    'deep-link-validator',
    'deep-links',
    'AASA & assetlinks.json',
    'Universal Links & App Links Validator',
    'Generate and live-validate iOS apple-app-site-association (AASA) and Android assetlinks.json files, headers, and native manifest snippets.',
  ],
  [
    'ios-privacy-manifest-generator',
    'diagnostics',
    'PrivacyInfo.xcprivacy',
    'iOS Privacy Manifest Generator',
    'Build an App Store-ready PrivacyInfo.xcprivacy file with Required Reason API declarations and presets for Capacitor, Firebase, Stripe, and AdMob.',
  ],
  [
    'app-icon-splash-generator',
    'store-assets',
    'iOS 18 & Android Adaptive',
    'App Icon & Splash Screen Generator',
    'Slice a 1024x1024 icon in your browser into iOS AppIcon, iOS 18 dark/tinted variants, Android adaptive mipmaps, and Capacitor assets ZIP.',
  ],
  [
    'ipa-apk-analyzer',
    'diagnostics',
    'Binary & 16KB audit',
    'IPA, APK & AAB Analyzer + 16KB Checker',
    'Inspect .ipa, .apk, and .aab packages locally: bundle ID, versions, permissions, Capacitor plugins, largest assets, and Android 16KB ELF alignment.',
  ],
  [
    'mobile-safe-area-simulator',
    'diagnostics',
    'Dynamic Island & Android 15+',
    'Safe Area & Edge-to-Edge CSS Simulator',
    'Preview iPhone Dynamic Island and Android 15/16 edge-to-edge bars and generate ready-to-copy env(safe-area-inset-*) CSS and Tailwind rules.',
  ],
  [
    'app-store-screenshot-generator',
    'store-assets',
    'Store listing kit',
    'App Store & Google Play Screenshot Framer',
    'Wrap raw mobile screenshots into App Store 6.9"/6.5" and Google Play frames with headlines, zero watermark, ZIP export, and ASO counters.',
  ],
  [
    'mobile-permissions-generator',
    'diagnostics',
    'Info.plist & Manifest',
    'iOS Info.plist & AndroidManifest Permissions Generator',
    'Pick native features like Camera, BLE, NFC, Location, or HealthKit to generate App Review-ready Info.plist keys and Android 14–16 manifest XML.',
  ],
]

export const toolCatalog: ToolCatalogItem[] = toolCatalogRows.map(([slug, category, eyebrow, name, summary]) => ({
  slug,
  category,
  eyebrow,
  name,
  summary,
  href: `tools/${slug}`,
}))

export function getToolBySlug(slug: ToolSlug): ToolCatalogItem {
  const item = toolCatalog.find((tool) => tool.slug === slug)
  if (!item) {
    throw new Error(`Unknown tool slug: ${slug}`)
  }
  return item
}
