export interface SafeAreaInsets {
  top: number
  right: number
  bottom: number
  left: number
}

export interface SafeAreaPreset {
  id: string
  name: string
  shortLabel: string
  platform: 'ios' | 'android'
  osVersion: string
  cutout: 'dynamic-island' | 'punch-hole' | 'none'
  navStyle: 'home-indicator' | 'gesture' | '3-button' | 'home-button'
  portrait: {
    width: number
    height: number
    insets: SafeAreaInsets
    keyboardHeight: number
  }
  landscape: {
    width: number
    height: number
    insets: SafeAreaInsets
    keyboardHeight: number
  }
  notes: string
}

export interface SafeAreaCodeOptions {
  presetId: string
  mode: 'css' | 'tailwind' | 'capacitor'
  fallbackTop: number
  fallbackBottom: number
}

export interface SafeAreaCodeOutput {
  preset: SafeAreaPreset
  label: string
  code: string
}

export const SAFE_AREA_PRESETS: SafeAreaPreset[] = [
  {
    id: 'iphone-16-pro',
    name: 'iPhone 16 Pro (Dynamic Island)',
    shortLabel: 'iPhone 16 Pro',
    platform: 'ios',
    osVersion: 'iOS 18',
    cutout: 'dynamic-island',
    navStyle: 'home-indicator',
    portrait: {
      width: 393,
      height: 852,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
      keyboardHeight: 336,
    },
    landscape: {
      width: 852,
      height: 393,
      insets: { top: 0, right: 59, bottom: 21, left: 59 },
      keyboardHeight: 218,
    },
    notes: 'Dynamic Island sits 11pt below the top edge, pushing safe-area-inset-top to 59px in portrait and left/right insets to 59px in landscape.',
  },
  {
    id: 'iphone-16-pro-max',
    name: 'iPhone 16 Pro Max (Dynamic Island)',
    shortLabel: 'iPhone 16 Pro Max',
    platform: 'ios',
    osVersion: 'iOS 18',
    cutout: 'dynamic-island',
    navStyle: 'home-indicator',
    portrait: {
      width: 440,
      height: 956,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
      keyboardHeight: 346,
    },
    landscape: {
      width: 956,
      height: 440,
      insets: { top: 0, right: 59, bottom: 21, left: 59 },
      keyboardHeight: 226,
    },
    notes: 'Larger 6.9-inch viewport with the same 59px Dynamic Island top inset and 34px Home Indicator bottom inset.',
  },
  {
    id: 'iphone-se',
    name: 'iPhone SE (Classic Status Bar)',
    shortLabel: 'iPhone SE',
    platform: 'ios',
    osVersion: 'iOS 18',
    cutout: 'none',
    navStyle: 'home-button',
    portrait: {
      width: 375,
      height: 667,
      insets: { top: 20, right: 0, bottom: 0, left: 0 },
      keyboardHeight: 260,
    },
    landscape: {
      width: 667,
      height: 375,
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
      keyboardHeight: 162,
    },
    notes: 'Physical Home button means bottom safe area is 0px, so always pair env(safe-area-inset-bottom) with a minimum spacing value using max().',
  },
  {
    id: 'pixel-9-gesture',
    name: 'Pixel 9 (Android 15/16 Gesture Nav)',
    shortLabel: 'Pixel 9 Gesture',
    platform: 'android',
    osVersion: 'Android 15 / 16',
    cutout: 'punch-hole',
    navStyle: 'gesture',
    portrait: {
      width: 412,
      height: 915,
      insets: { top: 36, right: 0, bottom: 24, left: 0 },
      keyboardHeight: 312,
    },
    landscape: {
      width: 915,
      height: 412,
      insets: { top: 24, right: 36, bottom: 24, left: 36 },
      keyboardHeight: 210,
    },
    notes: 'Android 15+ enforces edge-to-edge rendering for API 35+. Status bar and gesture pill overlap your WebView unless safe-area insets are injected.',
  },
  {
    id: 'galaxy-s25-3button',
    name: 'Samsung Galaxy S25 (3-Button Nav)',
    shortLabel: 'Galaxy S25 3-Btn',
    platform: 'android',
    osVersion: 'Android 15 / 16',
    cutout: 'punch-hole',
    navStyle: '3-button',
    portrait: {
      width: 384,
      height: 854,
      insets: { top: 32, right: 0, bottom: 48, left: 0 },
      keyboardHeight: 324,
    },
    landscape: {
      width: 854,
      height: 384,
      insets: { top: 24, right: 48, bottom: 0, left: 32 },
      keyboardHeight: 212,
    },
    notes: 'Traditional Android 3-button navigation claims 48px at the bottom in portrait (and on the right edge in landscape), breaking fixed tab bars without padding.',
  },
  {
    id: 'ipad-pro-13',
    name: 'iPad Pro 13" (Home Indicator)',
    shortLabel: 'iPad Pro 13"',
    platform: 'ios',
    osVersion: 'iPadOS 18',
    cutout: 'none',
    navStyle: 'home-indicator',
    portrait: {
      width: 1032,
      height: 1376,
      insets: { top: 24, right: 0, bottom: 20, left: 0 },
      keyboardHeight: 398,
    },
    landscape: {
      width: 1376,
      height: 1032,
      insets: { top: 24, right: 0, bottom: 20, left: 0 },
      keyboardHeight: 416,
    },
    notes: 'Consistent 24px status bar and 20px Home Indicator bar in both orientations; watch for floating keyboard and Stage Manager split view.',
  },
]

export function getSafeAreaPreset(presetId: string): SafeAreaPreset {
  return SAFE_AREA_PRESETS.find((preset) => preset.id === presetId) ?? SAFE_AREA_PRESETS[0]
}

export function generateSafeAreaCode(options: SafeAreaCodeOptions): SafeAreaCodeOutput {
  const preset = getSafeAreaPreset(options.presetId)
  const topFallback = Math.max(0, Math.round(Number.isFinite(options.fallbackTop) ? options.fallbackTop : preset.portrait.insets.top))
  const bottomFallback = Math.max(0, Math.round(Number.isFinite(options.fallbackBottom) ? options.fallbackBottom : preset.portrait.insets.bottom))

  if (options.mode === 'tailwind') {
    const code = `/* 1. Install Capgo Tailwind Capacitor utilities */
/* bun add @capgo/tailwind-capacitor */

/* 2. index.html — enable edge-to-edge viewport */
/* <meta name="viewport" content="viewport-fit=cover, width=device-width, initial-scale=1.0" /> */

/* 3. app.css (Tailwind CSS v4) */
@import "tailwindcss";

:root {
  --safe-area-inset-top: env(safe-area-inset-top, ${topFallback}px);
  --safe-area-inset-right: env(safe-area-inset-right, 0px);
  --safe-area-inset-bottom: env(safe-area-inset-bottom, ${bottomFallback}px);
  --safe-area-inset-left: env(safe-area-inset-left, 0px);
}

@utility pt-safe {
  padding-top: max(1rem, var(--safe-area-inset-top));
}

@utility pb-safe {
  padding-bottom: max(1rem, var(--safe-area-inset-bottom));
}

@utility px-safe {
  padding-left: max(1rem, var(--safe-area-inset-left));
  padding-right: max(1rem, var(--safe-area-inset-right));
}

/* Usage in components (${preset.name}):
<header class="sticky top-0 pt-safe px-safe bg-slate-950/90 backdrop-blur">...</header>
<nav class="fixed inset-x-0 bottom-0 pb-safe px-safe border-t border-white/10">...</nav>
*/`

    return {
      preset,
      label: 'Tailwind CSS v4 + safe-area utilities',
      code,
    }
  }

  if (options.mode === 'capacitor') {
    const code = `// capacitor.config.ts — ${preset.name} (${preset.osVersion})
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.example.app',
  appName: 'My App',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
  },
  android: {
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
}

export default config

// Ensure index.html includes:
// <meta name="viewport" content="viewport-fit=cover, width=device-width, initial-scale=1.0" />
// Fallback CSS variables when WebView env() reports 0px on Android 15+:
// --safe-area-inset-top: var(--capacitor-safe-area-top, env(safe-area-inset-top, ${topFallback}px));
// --safe-area-inset-bottom: var(--capacitor-safe-area-bottom, env(safe-area-inset-bottom, ${bottomFallback}px));`

    return {
      preset,
      label: 'capacitor.config.ts (iOS + Android 15/16 edge-to-edge)',
      code,
    }
  }

  const code = `<!-- index.html -->
<meta name="viewport" content="viewport-fit=cover, width=device-width, initial-scale=1.0" />

/* safe-area.css — tuned for ${preset.name} */
:root {
  --safe-area-inset-top: env(safe-area-inset-top, ${topFallback}px);
  --safe-area-inset-right: env(safe-area-inset-right, 0px);
  --safe-area-inset-bottom: env(safe-area-inset-bottom, ${bottomFallback}px);
  --safe-area-inset-left: env(safe-area-inset-left, 0px);
}

.app-header {
  padding-top: max(12px, var(--safe-area-inset-top));
  padding-left: max(16px, var(--safe-area-inset-left));
  padding-right: max(16px, var(--safe-area-inset-right));
}

.app-content {
  padding-left: max(16px, var(--safe-area-inset-left));
  padding-right: max(16px, var(--safe-area-inset-right));
}

.app-tabbar {
  padding-bottom: max(12px, var(--safe-area-inset-bottom));
  padding-left: max(16px, var(--safe-area-inset-left));
  padding-right: max(16px, var(--safe-area-inset-right));
}`

  return {
    preset,
    label: 'index.html + CSS env(safe-area-inset-*)',
    code,
  }
}
