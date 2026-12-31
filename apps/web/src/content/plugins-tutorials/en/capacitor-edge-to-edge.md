---
locale: en
---
# Using @capgo/capacitor-edge-to-edge

Handle **Android 15 and Android 16 edge-to-edge** WebView insets cleanly while injecting cross-platform `--safe-area-inset-*` CSS variables and styling status and navigation bars across Android, iOS (including Dynamic Island and home indicator), and Web.

For complete setup guides and `capacitor.config.ts` options, see the [Edge to Edge plugin documentation](/docs/plugins/edge-to-edge/). Migrating from `@capawesome/capacitor-android-edge-to-edge-support` or `@capacitor-community/safe-area`? See the [Migration & Comparison Guide](/migrate/capacitor-edge-to-edge/).

## Install

```bash
bun add @capgo/capacitor-edge-to-edge
bunx cap sync
```

## Configure Defaults (`capacitor.config.ts`)

```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.app',
  appName: 'My App',
  webDir: 'dist',
  plugins: {
    EdgeToEdge: {
      backgroundColor: '#0F172A',
      injectCssVariables: true,
      applyMargins: true,
    },
  },
};

export default config;
```

## Import & Runtime Usage

```typescript
import { EdgeToEdge } from '@capgo/capacitor-edge-to-edge';

// Read current safe-area insets in CSS pixels
const insets = await EdgeToEdge.getInsets();
console.log(insets); // { top: 59, right: 0, bottom: 34, left: 0 }

// Configure system bar backdrop color and icon contrast
await EdgeToEdge.setBackgroundColor({ color: '#0F172A' });
await EdgeToEdge.setStatusBarStyle({ style: 'light' });
await EdgeToEdge.setNavigationBarStyle({ style: 'light' });

// Listen for rotation, split-screen, or software keyboard inset changes
const listener = await EdgeToEdge.addListener('insetsChanged', (updated) => {
  console.log('Updated insets:', updated);
});

// Clean up listener
await listener.remove();
```

## API at a glance

| Method | Description |
| --- | --- |
| `enable()` | Enable edge-to-edge handling, apply configured margins and backdrop color, and inject CSS variables. |
| `disable()` | Disable edge-to-edge overrides and remove plugin-injected inline `--safe-area-inset-*` CSS variables. |
| `getInsets()` | Return current safe-area insets `{ top, right, bottom, left }` in CSS pixels. |
| `setBackgroundColor(options)` | Set the system bar and WebView backdrop color (`#RRGGBB` or `#AARRGGBB`). |
| `setStatusBarStyle(options)` | Set status bar icon and text appearance (`'light'` or `'dark'`). |
| `setNavigationBarStyle(options)` | Set Android navigation bar icon appearance (`'light'` or `'dark'`; no-op on iOS and Web). |
| `addListener('insetsChanged', fn)` | Subscribe to live `SafeAreaInsets` updates on rotation, resize, or keyboard appearance. |
| `removeAllListeners()` | Remove all registered listeners for this plugin. |
| `getPluginVersion()` | Return the native or web plugin version string. |
