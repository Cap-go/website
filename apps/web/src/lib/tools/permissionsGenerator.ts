export interface IosPermissionKeySpec {
  key: string
  defaultTemplate: string
}

export interface AndroidPermissionSpec {
  name: string
  maxSdkVersion?: number
  usesPermissionFlags?: string
}

export interface CapgoPluginReference {
  slug: string
  name: string
  packageName: string
}

export interface MobileCapabilitySpec {
  id: string
  label: string
  category: 'media' | 'location-connectivity' | 'device-identity' | 'personal-data'
  summary: string
  iosKeys: IosPermissionKeySpec[]
  androidPermissions: AndroidPermissionSpec[]
  androidFeatures?: string[]
  warnings: string[]
  plugin: CapgoPluginReference
}

export interface GeneratedPermissionsResult {
  infoPlistXml: string
  androidManifestXml: string
  warnings: string[]
  plugins: CapgoPluginReference[]
}

const iosKey = (key: string, defaultTemplate: string): IosPermissionKeySpec => ({ key, defaultTemplate })
const androidPerm = (name: string, maxSdkVersion?: number, usesPermissionFlags?: string): AndroidPermissionSpec => ({
  name,
  ...(maxSdkVersion !== undefined ? { maxSdkVersion } : {}),
  ...(usesPermissionFlags !== undefined ? { usesPermissionFlags } : {}),
})
const defineCapability = (
  id: string,
  label: string,
  category: MobileCapabilitySpec['category'],
  summary: string,
  iosKeys: IosPermissionKeySpec[],
  androidPermissions: AndroidPermissionSpec[],
  warnings: string[],
  plugin: readonly [slug: string, name: string, packageName: string],
  androidFeatures?: string[],
): MobileCapabilitySpec => ({
  id,
  label,
  category,
  summary,
  iosKeys,
  androidPermissions,
  ...(androidFeatures ? { androidFeatures } : {}),
  warnings,
  plugin: { slug: plugin[0], name: plugin[1], packageName: plugin[2] },
})

export const MOBILE_CAPABILITIES: MobileCapabilitySpec[] = [
  defineCapability(
    'camera',
    'Camera',
    'media',
    'Capture photos, videos, QR codes, or documents using the device camera.',
    [iosKey('NSCameraUsageDescription', '{appName} uses the camera so you can take profile photos and scan codes inside the app.')],
    [androidPerm('android.permission.CAMERA')],
    ['Mark android.hardware.camera as android:required="false" so tablets and Chromebooks without a rear camera remain eligible on Google Play.'],
    ['capacitor-camera-preview', 'Camera Preview', '@capgo/camera-preview'],
    ['<uses-feature android:name="android.hardware.camera" android:required="false" />'],
  ),
  defineCapability(
    'photo-library-read',
    'Photo Library (Read)',
    'media',
    'Pick or inspect existing photos and videos stored on the device.',
    [iosKey('NSPhotoLibraryUsageDescription', '{appName} accesses your photo library so you can select existing images to upload and share.')],
    [
      androidPerm('android.permission.READ_MEDIA_IMAGES'),
      androidPerm('android.permission.READ_MEDIA_VIDEO'),
      androidPerm('android.permission.READ_MEDIA_VISUAL_USER_SELECTED'),
      androidPerm('android.permission.READ_EXTERNAL_STORAGE', 32),
    ],
    ['Google Play restricts READ_MEDIA_IMAGES / READ_MEDIA_VIDEO to apps with a core gallery use case; use the Android Photo Picker if you only need one-off uploads.'],
    ['capacitor-photo-library', 'Photo Library', '@capgo/capacitor-photo-library'],
  ),
  defineCapability(
    'photo-library-write',
    'Photo Library (Write)',
    'media',
    'Save exported images, receipts, or videos into the device gallery.',
    [iosKey('NSPhotoLibraryAddUsageDescription', '{appName} saves exported images and receipts directly to your photo library when you tap Save.')],
    [androidPerm('android.permission.WRITE_EXTERNAL_STORAGE', 29)],
    ['Android 10+ writes to MediaStore without WRITE_EXTERNAL_STORAGE; cap it at android:maxSdkVersion="29" to avoid Play Console warnings.'],
    ['capacitor-photo-library', 'Photo Library', '@capgo/capacitor-photo-library'],
  ),
  defineCapability(
    'location-when-in-use',
    'Location When In Use',
    'location-connectivity',
    'Access foreground GPS location for maps, check-ins, or nearby search.',
    [iosKey('NSLocationWhenInUseUsageDescription', '{appName} uses your current location while the app is open to show nearby results and accurate directions.')],
    [androidPerm('android.permission.ACCESS_COARSE_LOCATION'), androidPerm('android.permission.ACCESS_FINE_LOCATION')],
    ['Android 12+ requires requesting ACCESS_COARSE_LOCATION alongside ACCESS_FINE_LOCATION so users can choose Approximate Location.'],
    ['capacitor-background-geolocation', 'Background Geolocation', '@capgo/background-geolocation'],
  ),
  defineCapability(
    'location-background',
    'Background Location',
    'location-connectivity',
    'Track movement while the screen is locked or the app is backgrounded.',
    [
      iosKey('NSLocationWhenInUseUsageDescription', '{appName} uses your location to track active trips and display your live route on the map.'),
      iosKey(
        'NSLocationAlwaysAndWhenInUseUsageDescription',
        '{appName} continues recording your active trip in the background so distance and route history stay accurate while your screen is locked.',
      ),
    ],
    [
      androidPerm('android.permission.ACCESS_COARSE_LOCATION'),
      androidPerm('android.permission.ACCESS_FINE_LOCATION'),
      androidPerm('android.permission.ACCESS_BACKGROUND_LOCATION'),
      androidPerm('android.permission.FOREGROUND_SERVICE'),
      androidPerm('android.permission.FOREGROUND_SERVICE_LOCATION'),
    ],
    [
      'Both Apple App Review and Google Play require a prominent in-app disclosure and a demo video justifying Background Location before approval.',
      'Android 14+ requires FOREGROUND_SERVICE_LOCATION and declaring android:foregroundServiceType="location" on your service.',
    ],
    ['capacitor-background-geolocation', 'Background Geolocation', '@capgo/background-geolocation'],
  ),
  defineCapability(
    'bluetooth-le',
    'Bluetooth LE',
    'location-connectivity',
    'Scan for and communicate with Bluetooth Low Energy peripherals and sensors.',
    [iosKey('NSBluetoothAlwaysUsageDescription', '{appName} uses Bluetooth to discover and connect to your nearby wireless devices and sync sensor readings.')],
    [
      androidPerm('android.permission.BLUETOOTH_SCAN', undefined, 'neverForLocation'),
      androidPerm('android.permission.BLUETOOTH_CONNECT'),
      androidPerm('android.permission.BLUETOOTH', 30),
      androidPerm('android.permission.BLUETOOTH_ADMIN', 30),
      androidPerm('android.permission.ACCESS_FINE_LOCATION', 30),
    ],
    ['Add android:usesPermissionFlags="neverForLocation" to BLUETOOTH_SCAN on Android 12+ unless you explicitly derive physical location from beacons.'],
    ['capacitor-bluetooth-low-energy', 'Bluetooth Low Energy', '@capgo/capacitor-bluetooth-low-energy'],
    ['<uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />'],
  ),
  defineCapability(
    'nfc',
    'NFC',
    'location-connectivity',
    'Read and write NDEF tags, smart cards, or contactless hardware passes.',
    [iosKey('NFCReaderUsageDescription', '{appName} uses NFC to scan compatible tags and badges when you hold them near the top of your phone.')],
    [androidPerm('android.permission.NFC')],
    ['On iOS, also enable the Near Field Communication Tag Reading capability in Xcode and your Apple Developer App ID.'],
    ['capacitor-nfc', 'NFC', '@capgo/capacitor-nfc'],
    ['<uses-feature android:name="android.hardware.nfc" android:required="false" />'],
  ),
  defineCapability(
    'microphone',
    'Microphone',
    'media',
    'Record voice memos, audio messages, calls, or speech transcription.',
    [iosKey('NSMicrophoneUsageDescription', '{appName} accesses your microphone so you can record voice notes and audio messages.')],
    [androidPerm('android.permission.RECORD_AUDIO')],
    ['If your app records audio in the background on Android 14+, also declare FOREGROUND_SERVICE and FOREGROUND_SERVICE_MICROPHONE.'],
    ['capacitor-audio-recorder', 'Audio Recorder', '@capgo/capacitor-audio-recorder'],
  ),
  defineCapability(
    'biometrics',
    'Face ID / Biometrics',
    'device-identity',
    'Unlock sensitive screens or autofill secrets with Face ID, Touch ID, or Android BiometricPrompt.',
    [iosKey('NSFaceIDUsageDescription', '{appName} uses Face ID to quickly and securely unlock your account and confirm sensitive actions.')],
    [androidPerm('android.permission.USE_BIOMETRIC')],
    ['App Store Review rejects apps that omit NSFaceIDUsageDescription when linking LocalAuthentication on Face ID devices.'],
    ['capacitor-native-biometric', 'Native Biometric', '@capgo/capacitor-native-biometric'],
  ),
  defineCapability(
    'push-notifications',
    'Push Notifications',
    'device-identity',
    'Display local or remote push notifications on iOS and Android 13–16.',
    [],
    [androidPerm('android.permission.POST_NOTIFICATIONS')],
    [
      'Android 13+ (API 33+) treats POST_NOTIFICATIONS as a runtime permission; request it contextually instead of on first launch.',
      'iOS does not use an Info.plist UsageDescription string for push, but requires the Push Notifications capability and UIBackgroundModes remote-notification for silent pushes.',
    ],
    ['capacitor-notifications', 'Notifications', '@capgo/capacitor-notifications'],
  ),
  defineCapability(
    'contacts',
    'Contacts',
    'personal-data',
    'Look up or invite friends from the user address book.',
    [iosKey('NSContactsUsageDescription', '{appName} accesses your contacts so you can select people to invite or share items with directly.')],
    [androidPerm('android.permission.READ_CONTACTS')],
    ['iOS 18 introduces Limited Contacts access; handle partial contact lists gracefully without blocking the user.'],
    ['capacitor-contacts', 'Contacts', '@capgo/capacitor-contacts'],
  ),
  defineCapability(
    'calendar',
    'Calendar',
    'personal-data',
    'Read upcoming schedule events or add bookings to the native calendar.',
    [
      iosKey('NSCalendarsFullAccessUsageDescription', '{appName} accesses your calendar so you can view existing events and add confirmed bookings automatically.'),
      iosKey('NSCalendarsUsageDescription', '{appName} accesses your calendar so you can view existing events and add confirmed bookings automatically.'),
    ],
    [androidPerm('android.permission.READ_CALENDAR'), androidPerm('android.permission.WRITE_CALENDAR')],
    [
      'iOS 17+ requires NSCalendarsFullAccessUsageDescription (or NSCalendarsWriteOnlyAccessUsageDescription for add-only flows); keep NSCalendarsUsageDescription only if supporting iOS 16.',
    ],
    ['capacitor-calendar', 'Calendar', '@capgo/capacitor-calendar'],
  ),
  defineCapability(
    'health',
    'HealthKit / Health Connect',
    'personal-data',
    'Sync steps, workouts, heart rate, and wellness metrics with Apple Health and Android Health Connect.',
    [
      iosKey('NSHealthShareUsageDescription', '{appName} reads your step count and workout summaries from Apple Health to display daily activity insights.'),
      iosKey('NSHealthUpdateUsageDescription', '{appName} writes completed workout sessions back to Apple Health so your fitness rings stay up to date.'),
    ],
    [androidPerm('android.permission.health.READ_STEPS'), androidPerm('android.permission.health.READ_HEART_RATE')],
    [
      'Google Play requires completing the Health Apps declaration form and showing a privacy policy intent for Health Connect permissions.',
      'Apple rejects HealthKit apps that share health data with advertising or data broker SDKs.',
    ],
    ['capacitor-health', 'Health', '@capgo/capacitor-health'],
  ),
  defineCapability(
    'att',
    'App Tracking Transparency (ATT)',
    'device-identity',
    'Request iOS IDFA tracking consent and Android Advertising ID access for attribution or ads.',
    [iosKey('NSUserTrackingUsageDescription', '{appName} uses this identifier to measure campaign effectiveness and show more relevant offers across apps and websites.')],
    [androidPerm('com.google.android.gms.permission.AD_ID')],
    [
      'App Store Review checks that NSUserTrackingUsageDescription does not incentivize users (such as promising rewards) to tap Allow.',
      'Declare Advertising ID usage accurately in the Google Play Data Safety and Advertising ID declarations.',
    ],
    ['capacitor-app-tracking-transparency', 'App Tracking Transparency', '@capgo/capacitor-app-tracking-transparency'],
  ),
]

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

export function generatePermissionSnippets(selectedIds: string[], appName: string, customReasons: Record<string, string> = {}): GeneratedPermissionsResult {
  const safeAppName = appName.trim() || 'My App'
  const selectedSet = new Set(selectedIds)
  const activeSpecs = MOBILE_CAPABILITIES.filter((cap) => selectedSet.has(cap.id))

  const iosKeyMap = new Map<string, string>()
  const androidPermMap = new Map<string, AndroidPermissionSpec>()
  const androidFeatureSet = new Set<string>()
  const warningSet = new Set<string>()
  const pluginMap = new Map<string, CapgoPluginReference>()

  for (const spec of activeSpecs) {
    for (const iosKey of spec.iosKeys) {
      const custom = customReasons[iosKey.key]?.trim()
      const resolved = (custom && custom.length > 0 ? custom : iosKey.defaultTemplate).replaceAll('{appName}', safeAppName)
      iosKeyMap.set(iosKey.key, resolved)
    }

    for (const perm of spec.androidPermissions) {
      const existing = androidPermMap.get(perm.name)
      if (!existing) {
        androidPermMap.set(perm.name, { ...perm })
      } else {
        // Keep the broader permission if one capability has no maxSdkVersion
        if (existing.maxSdkVersion !== undefined && perm.maxSdkVersion === undefined) {
          delete existing.maxSdkVersion
        }
        if (!existing.usesPermissionFlags && perm.usesPermissionFlags) {
          existing.usesPermissionFlags = perm.usesPermissionFlags
        }
      }
    }

    for (const feature of spec.androidFeatures ?? []) {
      androidFeatureSet.add(feature)
    }

    for (const warning of spec.warnings) {
      warningSet.add(warning)
    }

    pluginMap.set(spec.plugin.slug, spec.plugin)
  }

  const iosLines: string[] = []
  if (iosKeyMap.size === 0) {
    iosLines.push('<!-- Select at least one capability with iOS usage descriptions to generate Info.plist keys -->')
  } else {
    iosLines.push('<!-- Add inside the root <dict> in ios/App/App/Info.plist -->')
    for (const [key, reason] of iosKeyMap.entries()) {
      iosLines.push(`<key>${escapeXml(key)}</key>`)
      iosLines.push(`<string>${escapeXml(reason)}</string>`)
    }
  }

  const androidLines: string[] = []
  if (androidPermMap.size === 0 && androidFeatureSet.size === 0) {
    androidLines.push('<!-- Select at least one capability to generate AndroidManifest.xml permissions -->')
  } else {
    androidLines.push('<!-- Add inside <manifest> in android/app/src/main/AndroidManifest.xml -->')
    for (const perm of androidPermMap.values()) {
      const attrs = [`android:name="${escapeXml(perm.name)}"`]
      if (perm.maxSdkVersion !== undefined) {
        attrs.push(`android:maxSdkVersion="${perm.maxSdkVersion}"`)
      }
      if (perm.usesPermissionFlags) {
        attrs.push(`android:usesPermissionFlags="${escapeXml(perm.usesPermissionFlags)}"`)
      }
      androidLines.push(`<uses-permission ${attrs.join(' ')} />`)
    }
    for (const feature of androidFeatureSet) {
      androidLines.push(feature)
    }
  }

  return {
    infoPlistXml: iosLines.join('\n'),
    androidManifestXml: androidLines.join('\n'),
    warnings: [...warningSet],
    plugins: [...pluginMap.values()],
  }
}
