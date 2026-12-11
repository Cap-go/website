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

export const MOBILE_CAPABILITIES: MobileCapabilitySpec[] = [
  {
    id: 'camera',
    label: 'Camera',
    category: 'media',
    summary: 'Capture photos, videos, QR codes, or documents using the device camera.',
    iosKeys: [
      {
        key: 'NSCameraUsageDescription',
        defaultTemplate: '{appName} uses the camera so you can take profile photos and scan codes inside the app.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.CAMERA' }],
    androidFeatures: ['<uses-feature android:name="android.hardware.camera" android:required="false" />'],
    warnings: ['Mark android.hardware.camera as android:required="false" so tablets and Chromebooks without a rear camera remain eligible on Google Play.'],
    plugin: {
      slug: 'capacitor-camera-preview',
      name: 'Camera Preview',
      packageName: '@capgo/camera-preview',
    },
  },
  {
    id: 'photo-library-read',
    label: 'Photo Library (Read)',
    category: 'media',
    summary: 'Pick or inspect existing photos and videos stored on the device.',
    iosKeys: [
      {
        key: 'NSPhotoLibraryUsageDescription',
        defaultTemplate: '{appName} accesses your photo library so you can select existing images to upload and share.',
      },
    ],
    androidPermissions: [
      { name: 'android.permission.READ_MEDIA_IMAGES' },
      { name: 'android.permission.READ_MEDIA_VIDEO' },
      { name: 'android.permission.READ_MEDIA_VISUAL_USER_SELECTED' },
      { name: 'android.permission.READ_EXTERNAL_STORAGE', maxSdkVersion: 32 },
    ],
    warnings: ['Google Play restricts READ_MEDIA_IMAGES / READ_MEDIA_VIDEO to apps with a core gallery use case; use the Android Photo Picker if you only need one-off uploads.'],
    plugin: {
      slug: 'capacitor-photo-library',
      name: 'Photo Library',
      packageName: '@capgo/capacitor-photo-library',
    },
  },
  {
    id: 'photo-library-write',
    label: 'Photo Library (Write)',
    category: 'media',
    summary: 'Save exported images, receipts, or videos into the device gallery.',
    iosKeys: [
      {
        key: 'NSPhotoLibraryAddUsageDescription',
        defaultTemplate: '{appName} saves exported images and receipts directly to your photo library when you tap Save.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.WRITE_EXTERNAL_STORAGE', maxSdkVersion: 29 }],
    warnings: ['Android 10+ writes to MediaStore without WRITE_EXTERNAL_STORAGE; cap it at android:maxSdkVersion="29" to avoid Play Console warnings.'],
    plugin: {
      slug: 'capacitor-photo-library',
      name: 'Photo Library',
      packageName: '@capgo/capacitor-photo-library',
    },
  },
  {
    id: 'location-when-in-use',
    label: 'Location When In Use',
    category: 'location-connectivity',
    summary: 'Access foreground GPS location for maps, check-ins, or nearby search.',
    iosKeys: [
      {
        key: 'NSLocationWhenInUseUsageDescription',
        defaultTemplate: '{appName} uses your current location while the app is open to show nearby results and accurate directions.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.ACCESS_COARSE_LOCATION' }, { name: 'android.permission.ACCESS_FINE_LOCATION' }],
    warnings: ['Android 12+ requires requesting ACCESS_COARSE_LOCATION alongside ACCESS_FINE_LOCATION so users can choose Approximate Location.'],
    plugin: {
      slug: 'capacitor-background-geolocation',
      name: 'Background Geolocation',
      packageName: '@capgo/background-geolocation',
    },
  },
  {
    id: 'location-background',
    label: 'Background Location',
    category: 'location-connectivity',
    summary: 'Track movement while the screen is locked or the app is backgrounded.',
    iosKeys: [
      {
        key: 'NSLocationWhenInUseUsageDescription',
        defaultTemplate: '{appName} uses your location to track active trips and display your live route on the map.',
      },
      {
        key: 'NSLocationAlwaysAndWhenInUseUsageDescription',
        defaultTemplate: '{appName} continues recording your active trip in the background so distance and route history stay accurate while your screen is locked.',
      },
    ],
    androidPermissions: [
      { name: 'android.permission.ACCESS_COARSE_LOCATION' },
      { name: 'android.permission.ACCESS_FINE_LOCATION' },
      { name: 'android.permission.ACCESS_BACKGROUND_LOCATION' },
      { name: 'android.permission.FOREGROUND_SERVICE' },
      { name: 'android.permission.FOREGROUND_SERVICE_LOCATION' },
    ],
    warnings: [
      'Both Apple App Review and Google Play require a prominent in-app disclosure and a demo video justifying Background Location before approval.',
      'Android 14+ requires FOREGROUND_SERVICE_LOCATION and declaring android:foregroundServiceType="location" on your service.',
    ],
    plugin: {
      slug: 'capacitor-background-geolocation',
      name: 'Background Geolocation',
      packageName: '@capgo/background-geolocation',
    },
  },
  {
    id: 'bluetooth-le',
    label: 'Bluetooth LE',
    category: 'location-connectivity',
    summary: 'Scan for and communicate with Bluetooth Low Energy peripherals and sensors.',
    iosKeys: [
      {
        key: 'NSBluetoothAlwaysUsageDescription',
        defaultTemplate: '{appName} uses Bluetooth to discover and connect to your nearby wireless devices and sync sensor readings.',
      },
    ],
    androidPermissions: [
      { name: 'android.permission.BLUETOOTH_SCAN', usesPermissionFlags: 'neverForLocation' },
      { name: 'android.permission.BLUETOOTH_CONNECT' },
      { name: 'android.permission.BLUETOOTH', maxSdkVersion: 30 },
      { name: 'android.permission.BLUETOOTH_ADMIN', maxSdkVersion: 30 },
    ],
    androidFeatures: ['<uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />'],
    warnings: ['Add android:usesPermissionFlags="neverForLocation" to BLUETOOTH_SCAN on Android 12+ unless you explicitly derive physical location from beacons.'],
    plugin: {
      slug: 'capacitor-bluetooth-low-energy',
      name: 'Bluetooth Low Energy',
      packageName: '@capgo/capacitor-bluetooth-low-energy',
    },
  },
  {
    id: 'nfc',
    label: 'NFC',
    category: 'location-connectivity',
    summary: 'Read and write NDEF tags, smart cards, or contactless hardware passes.',
    iosKeys: [
      {
        key: 'NFCReaderUsageDescription',
        defaultTemplate: '{appName} uses NFC to scan compatible tags and badges when you hold them near the top of your phone.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.NFC' }],
    androidFeatures: ['<uses-feature android:name="android.hardware.nfc" android:required="false" />'],
    warnings: ['On iOS, also enable the Near Field Communication Tag Reading capability in Xcode and your Apple Developer App ID.'],
    plugin: {
      slug: 'capacitor-nfc',
      name: 'NFC',
      packageName: '@capgo/capacitor-nfc',
    },
  },
  {
    id: 'microphone',
    label: 'Microphone',
    category: 'media',
    summary: 'Record voice memos, audio messages, calls, or speech transcription.',
    iosKeys: [
      {
        key: 'NSMicrophoneUsageDescription',
        defaultTemplate: '{appName} accesses your microphone so you can record voice notes and audio messages.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.RECORD_AUDIO' }],
    warnings: ['If your app records audio in the background on Android 14+, also declare FOREGROUND_SERVICE and FOREGROUND_SERVICE_MICROPHONE.'],
    plugin: {
      slug: 'capacitor-audio-recorder',
      name: 'Audio Recorder',
      packageName: '@capgo/capacitor-audio-recorder',
    },
  },
  {
    id: 'biometrics',
    label: 'Face ID / Biometrics',
    category: 'device-identity',
    summary: 'Unlock sensitive screens or autofill secrets with Face ID, Touch ID, or Android BiometricPrompt.',
    iosKeys: [
      {
        key: 'NSFaceIDUsageDescription',
        defaultTemplate: '{appName} uses Face ID to quickly and securely unlock your account and confirm sensitive actions.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.USE_BIOMETRIC' }],
    warnings: ['App Store Review rejects apps that omit NSFaceIDUsageDescription when linking LocalAuthentication on Face ID devices.'],
    plugin: {
      slug: 'capacitor-native-biometric',
      name: 'Native Biometric',
      packageName: '@capgo/capacitor-native-biometric',
    },
  },
  {
    id: 'push-notifications',
    label: 'Push Notifications',
    category: 'device-identity',
    summary: 'Display local or remote push notifications on iOS and Android 13–16.',
    iosKeys: [],
    androidPermissions: [{ name: 'android.permission.POST_NOTIFICATIONS' }],
    warnings: [
      'Android 13+ (API 33+) treats POST_NOTIFICATIONS as a runtime permission; request it contextually instead of on first launch.',
      'iOS does not use an Info.plist UsageDescription string for push, but requires the Push Notifications capability and UIBackgroundModes remote-notification for silent pushes.',
    ],
    plugin: {
      slug: 'capacitor-notifications',
      name: 'Notifications',
      packageName: '@capgo/capacitor-notifications',
    },
  },
  {
    id: 'contacts',
    label: 'Contacts',
    category: 'personal-data',
    summary: 'Look up or invite friends from the user address book.',
    iosKeys: [
      {
        key: 'NSContactsUsageDescription',
        defaultTemplate: '{appName} accesses your contacts so you can select people to invite or share items with directly.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.READ_CONTACTS' }],
    warnings: ['iOS 18 introduces Limited Contacts access; handle partial contact lists gracefully without blocking the user.'],
    plugin: {
      slug: 'capacitor-contacts',
      name: 'Contacts',
      packageName: '@capgo/capacitor-contacts',
    },
  },
  {
    id: 'calendar',
    label: 'Calendar',
    category: 'personal-data',
    summary: 'Read upcoming schedule events or add bookings to the native calendar.',
    iosKeys: [
      {
        key: 'NSCalendarsFullAccessUsageDescription',
        defaultTemplate: '{appName} accesses your calendar so you can view existing events and add confirmed bookings automatically.',
      },
      {
        key: 'NSCalendarsUsageDescription',
        defaultTemplate: '{appName} accesses your calendar so you can view existing events and add confirmed bookings automatically.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.READ_CALENDAR' }, { name: 'android.permission.WRITE_CALENDAR' }],
    warnings: [
      'iOS 17+ requires NSCalendarsFullAccessUsageDescription (or NSCalendarsWriteOnlyAccessUsageDescription for add-only flows); keep NSCalendarsUsageDescription only if supporting iOS 16.',
    ],
    plugin: {
      slug: 'capacitor-calendar',
      name: 'Calendar',
      packageName: '@capgo/capacitor-calendar',
    },
  },
  {
    id: 'health',
    label: 'HealthKit / Health Connect',
    category: 'personal-data',
    summary: 'Sync steps, workouts, heart rate, and wellness metrics with Apple Health and Android Health Connect.',
    iosKeys: [
      {
        key: 'NSHealthShareUsageDescription',
        defaultTemplate: '{appName} reads your step count and workout summaries from Apple Health to display daily activity insights.',
      },
      {
        key: 'NSHealthUpdateUsageDescription',
        defaultTemplate: '{appName} writes completed workout sessions back to Apple Health so your fitness rings stay up to date.',
      },
    ],
    androidPermissions: [{ name: 'android.permission.health.READ_STEPS' }, { name: 'android.permission.health.READ_HEART_RATE' }],
    warnings: [
      'Google Play requires completing the Health Apps declaration form and showing a privacy policy intent for Health Connect permissions.',
      'Apple rejects HealthKit apps that share health data with advertising or data broker SDKs.',
    ],
    plugin: {
      slug: 'capacitor-health',
      name: 'Health',
      packageName: '@capgo/capacitor-health',
    },
  },
  {
    id: 'att',
    label: 'App Tracking Transparency (ATT)',
    category: 'device-identity',
    summary: 'Request iOS IDFA tracking consent and Android Advertising ID access for attribution or ads.',
    iosKeys: [
      {
        key: 'NSUserTrackingUsageDescription',
        defaultTemplate: '{appName} uses this identifier to measure campaign effectiveness and show more relevant offers across apps and websites.',
      },
    ],
    androidPermissions: [{ name: 'com.google.android.gms.permission.AD_ID' }],
    warnings: [
      'App Store Review checks that NSUserTrackingUsageDescription does not incentivize users (such as promising rewards) to tap Allow.',
      'Declare Advertising ID usage accurately in the Google Play Data Safety and Advertising ID declarations.',
    ],
    plugin: {
      slug: 'capacitor-app-tracking-transparency',
      name: 'App Tracking Transparency',
      packageName: '@capgo/capacitor-app-tracking-transparency',
    },
  },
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
