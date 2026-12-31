export interface IosIconSpec {
  filename: string
  size: number
  idiom: 'universal'
  platform: 'ios'
  appearance?: 'dark' | 'tinted'
  description: string
}

export interface AndroidMipmapSpec {
  density: 'mdpi' | 'hdpi' | 'xhdpi' | 'xxhdpi' | 'xxxhdpi'
  legacySize: number
  adaptiveSize: number
  legacyPath: string
  roundPath: string
  foregroundPath: string
  monochromePath: string
}

export interface CapacitorAssetSpec {
  path: string
  width: number
  height: number
  kind: 'icon-only' | 'icon-foreground' | 'icon-background' | 'splash' | 'splash-dark'
  description: string
}

export interface IosContentsImageEntry {
  filename: string
  idiom: 'universal'
  platform: 'ios'
  size: '1024x1024'
  appearances?: Array<{ appearance: 'luminosity'; value: 'dark' | 'tinted' }>
}

export interface IosContentsManifest {
  images: IosContentsImageEntry[]
  info: {
    author: 'xcode'
    version: 1
  }
}

export interface AndroidAdaptiveXmlBundle {
  icLauncherXml: string
  icLauncherRoundXml: string
  icLauncherBackgroundXml: string
}

export const IOS_APP_ICON_SPECS: IosIconSpec[] = [
  {
    filename: 'AppIcon-1024.png',
    size: 1024,
    idiom: 'universal',
    platform: 'ios',
    description: 'Default light App Store and home screen icon (1024×1024)',
  },
  {
    filename: 'AppIcon-1024-dark.png',
    size: 1024,
    idiom: 'universal',
    platform: 'ios',
    appearance: 'dark',
    description: 'iOS 18+ dark mode icon variant (1024×1024)',
  },
  {
    filename: 'AppIcon-1024-tinted.png',
    size: 1024,
    idiom: 'universal',
    platform: 'ios',
    appearance: 'tinted',
    description: 'iOS 18+ grayscale tinted icon variant (1024×1024)',
  },
]

export const ANDROID_MIPMAP_SPECS: AndroidMipmapSpec[] = [
  {
    density: 'mdpi',
    legacySize: 48,
    adaptiveSize: 108,
    legacyPath: 'android/res/mipmap-mdpi/ic_launcher.png',
    roundPath: 'android/res/mipmap-mdpi/ic_launcher_round.png',
    foregroundPath: 'android/res/mipmap-mdpi/ic_launcher_foreground.png',
    monochromePath: 'android/res/mipmap-mdpi/ic_launcher_monochrome.png',
  },
  {
    density: 'hdpi',
    legacySize: 72,
    adaptiveSize: 162,
    legacyPath: 'android/res/mipmap-hdpi/ic_launcher.png',
    roundPath: 'android/res/mipmap-hdpi/ic_launcher_round.png',
    foregroundPath: 'android/res/mipmap-hdpi/ic_launcher_foreground.png',
    monochromePath: 'android/res/mipmap-hdpi/ic_launcher_monochrome.png',
  },
  {
    density: 'xhdpi',
    legacySize: 96,
    adaptiveSize: 216,
    legacyPath: 'android/res/mipmap-xhdpi/ic_launcher.png',
    roundPath: 'android/res/mipmap-xhdpi/ic_launcher_round.png',
    foregroundPath: 'android/res/mipmap-xhdpi/ic_launcher_foreground.png',
    monochromePath: 'android/res/mipmap-xhdpi/ic_launcher_monochrome.png',
  },
  {
    density: 'xxhdpi',
    legacySize: 144,
    adaptiveSize: 324,
    legacyPath: 'android/res/mipmap-xxhdpi/ic_launcher.png',
    roundPath: 'android/res/mipmap-xxhdpi/ic_launcher_round.png',
    foregroundPath: 'android/res/mipmap-xxhdpi/ic_launcher_foreground.png',
    monochromePath: 'android/res/mipmap-xxhdpi/ic_launcher_monochrome.png',
  },
  {
    density: 'xxxhdpi',
    legacySize: 192,
    adaptiveSize: 432,
    legacyPath: 'android/res/mipmap-xxxhdpi/ic_launcher.png',
    roundPath: 'android/res/mipmap-xxxhdpi/ic_launcher_round.png',
    foregroundPath: 'android/res/mipmap-xxxhdpi/ic_launcher_foreground.png',
    monochromePath: 'android/res/mipmap-xxxhdpi/ic_launcher_monochrome.png',
  },
]

export const CAPACITOR_ASSET_SPECS: CapacitorAssetSpec[] = [
  {
    path: 'assets/icon-only.png',
    width: 1024,
    height: 1024,
    kind: 'icon-only',
    description: 'Primary app icon for @capacitor/assets (1024×1024)',
  },
  {
    path: 'assets/icon-foreground.png',
    width: 1024,
    height: 1024,
    kind: 'icon-foreground',
    description: 'Adaptive foreground layer with safe-zone padding (1024×1024)',
  },
  {
    path: 'assets/icon-background.png',
    width: 1024,
    height: 1024,
    kind: 'icon-background',
    description: 'Solid adaptive background layer (1024×1024)',
  },
  {
    path: 'assets/splash.png',
    width: 2732,
    height: 2732,
    kind: 'splash',
    description: 'Light splash screen canvas for iOS and Android (2732×2732)',
  },
  {
    path: 'assets/splash-dark.png',
    width: 2732,
    height: 2732,
    kind: 'splash-dark',
    description: 'Dark mode splash screen canvas (2732×2732)',
  },
]

export function normalizeHexColor(hex: string, fallback = '#0F172A'): string {
  const cleaned = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((c) => `${c}${c}`)
      .join('')
    return `#${expanded.toUpperCase()}`
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`
  }
  return fallback.toUpperCase()
}

export function buildIosContentsJson(options: { includeDarkTinted: boolean }): string {
  const images: IosContentsImageEntry[] = [
    {
      filename: 'AppIcon-1024.png',
      idiom: 'universal',
      platform: 'ios',
      size: '1024x1024',
    },
  ]

  if (options.includeDarkTinted) {
    images.push(
      {
        appearances: [{ appearance: 'luminosity', value: 'dark' }],
        filename: 'AppIcon-1024-dark.png',
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
      {
        appearances: [{ appearance: 'luminosity', value: 'tinted' }],
        filename: 'AppIcon-1024-tinted.png',
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
    )
  }

  const manifest: IosContentsManifest = {
    images,
    info: {
      author: 'xcode',
      version: 1,
    },
  }

  return `${JSON.stringify(manifest, null, 2)}\n`
}

export function buildAndroidAdaptiveIconXml(backgroundHex: string): AndroidAdaptiveXmlBundle {
  const safeHex = normalizeHexColor(backgroundHex)

  const icLauncherXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`

  const icLauncherRoundXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`

  const icLauncherBackgroundXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${safeHex}</color>
</resources>
`

  return {
    icLauncherXml,
    icLauncherRoundXml,
    icLauncherBackgroundXml,
  }
}
