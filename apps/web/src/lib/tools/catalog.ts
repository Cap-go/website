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

export const toolCatalog: ToolCatalogItem[] = [
  {
    slug: 'ios-certificate-generator',
    name: 'iOS Certificate Generator',
    summary: 'Create an iOS distribution or development certificate without a Mac: get an Apple-ready CSR and private key, then a .p12 for signing.',
    href: 'tools/ios-certificate-generator',
    eyebrow: 'CSR + private key',
    category: 'signing',
  },
  {
    slug: 'ios-udid-finder',
    name: 'UDID Finder',
    summary: 'Free UDID lookup for iPhone and iPad in Safari. Get your UDID without a Mac or iTunes, plus model, serial, and iOS version.',
    href: 'tools/ios-udid-finder',
    eyebrow: 'Profile service',
    category: 'signing',
  },
  {
    slug: 'android-keystore-generator',
    name: 'Android Keystore Generator',
    summary: 'Generate an Android keystore online without Android Studio: a PKCS#12 release key with SHA-1 and SHA-256 fingerprints for Google Play.',
    href: 'tools/android-keystore-generator',
    eyebrow: 'PKCS#12 keystore',
    category: 'signing',
  },
  {
    slug: 'ios-provisioning-profile-inspector',
    name: 'iOS Provisioning Profile Inspector',
    summary: 'Decode .mobileprovision files locally in your browser: view Bundle ID, Team ID, entitlements, expiry, UDIDs, and match against a .cer or .p12.',
    href: 'tools/ios-provisioning-profile-inspector',
    eyebrow: 'Provisioning & match',
    category: 'signing',
  },
  {
    slug: 'p12-certificate-converter',
    name: '.p12 Certificate Converter & Validator',
    summary: 'Convert Apple .cer and .key files into a .p12, inspect expiry and fingerprints, fix OpenSSL 3 legacy errors, and export Base64 for CI.',
    href: 'tools/p12-certificate-converter',
    eyebrow: 'PKCS#12 & CI Base64',
    category: 'signing',
  },
  {
    slug: 'android-sha256-fingerprint-extractor',
    name: 'Android SHA-1, SHA-256 & Key Hash Extractor',
    summary: 'Extract SHA-1, SHA-256, and Facebook Base64 key hashes from an Android .p12 keystore, PEM certificate, or signed APK/AAB without keytool.',
    href: 'tools/android-sha256-fingerprint-extractor',
    eyebrow: 'Firebase & Social Login',
    category: 'signing',
  },
  {
    slug: 'deep-link-validator',
    name: 'Universal Links & App Links Validator',
    summary: 'Generate and live-validate iOS apple-app-site-association (AASA) and Android assetlinks.json files, headers, and native manifest snippets.',
    href: 'tools/deep-link-validator',
    eyebrow: 'AASA & assetlinks.json',
    category: 'deep-links',
  },
  {
    slug: 'ios-privacy-manifest-generator',
    name: 'iOS Privacy Manifest Generator',
    summary: 'Build an App Store-ready PrivacyInfo.xcprivacy file with Required Reason API declarations and presets for Capacitor, Firebase, Stripe, and AdMob.',
    href: 'tools/ios-privacy-manifest-generator',
    eyebrow: 'PrivacyInfo.xcprivacy',
    category: 'diagnostics',
  },
  {
    slug: 'app-icon-splash-generator',
    name: 'App Icon & Splash Screen Generator',
    summary: 'Slice a 1024x1024 icon in your browser into iOS AppIcon, iOS 18 dark/tinted variants, Android adaptive mipmaps, and Capacitor assets ZIP.',
    href: 'tools/app-icon-splash-generator',
    eyebrow: 'iOS 18 & Android Adaptive',
    category: 'store-assets',
  },
  {
    slug: 'ipa-apk-analyzer',
    name: 'IPA, APK & AAB Analyzer + 16KB Checker',
    summary: 'Inspect .ipa, .apk, and .aab packages locally: bundle ID, versions, permissions, Capacitor plugins, largest assets, and Android 16KB ELF alignment.',
    href: 'tools/ipa-apk-analyzer',
    eyebrow: 'Binary & 16KB audit',
    category: 'diagnostics',
  },
  {
    slug: 'mobile-safe-area-simulator',
    name: 'Safe Area & Edge-to-Edge CSS Simulator',
    summary: 'Preview iPhone Dynamic Island and Android 15/16 edge-to-edge bars and generate ready-to-copy env(safe-area-inset-*) CSS and Tailwind rules.',
    href: 'tools/mobile-safe-area-simulator',
    eyebrow: 'Dynamic Island & Android 15+',
    category: 'diagnostics',
  },
  {
    slug: 'app-store-screenshot-generator',
    name: 'App Store & Google Play Screenshot Framer',
    summary: 'Wrap raw mobile screenshots into App Store 6.9"/6.5" and Google Play frames with headlines, zero watermark, ZIP export, and ASO counters.',
    href: 'tools/app-store-screenshot-generator',
    eyebrow: 'Store listing kit',
    category: 'store-assets',
  },
  {
    slug: 'mobile-permissions-generator',
    name: 'iOS Info.plist & AndroidManifest Permissions Generator',
    summary: 'Pick native features like Camera, BLE, NFC, Location, or HealthKit to generate App Review-ready Info.plist keys and Android 14–16 manifest XML.',
    href: 'tools/mobile-permissions-generator',
    eyebrow: 'Info.plist & Manifest',
    category: 'diagnostics',
  },
]

export function getToolBySlug(slug: ToolSlug): ToolCatalogItem {
  const item = toolCatalog.find((tool) => tool.slug === slug)
  if (!item) {
    throw new Error(`Unknown tool slug: ${slug}`)
  }
  return item
}
