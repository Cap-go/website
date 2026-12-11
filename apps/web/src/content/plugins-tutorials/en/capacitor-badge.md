---
locale: en
---
# Using @capgo/capacitor-badge

Read, set, increment, decrement, and clear your Capacitor 9 app icon badge count across **iOS 16+** (`UNUserNotificationCenter.setBadgeCount`), **Android launchers** (Samsung, Huawei, Honor, Sony, HTC, OPPO, Vivo, ASUS, Nova, Apex, LG, ZUK, plus Android 8+ notification badge channels), and **Web PWAs** (`navigator.setAppBadge`) with optional persistence and auto-clear on resume.

For complete setup guides and `capacitor.config.ts` options, see the [Badge plugin documentation](/docs/plugins/badge/). Migrating from `@capawesome/capacitor-badge`? See the [Migration & Comparison Guide](/migrate/capacitor-badge/).

## Install

```bash
bun add @capgo/capacitor-badge
bunx cap sync
```

## Configure (`capacitor.config.ts`)

```typescript
/// <reference types="@capgo/capacitor-badge" />

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.app',
  appName: 'Example App',
  plugins: {
    Badge: {
      persist: true,
      autoClear: false,
    },
  },
};

export default config;
```

## Import & Quick Start

```typescript
import { Badge } from '@capgo/capacitor-badge';

const { isSupported } = await Badge.isSupported();
if (isSupported) {
  const permissions = await Badge.checkPermissions();
  if (permissions.display !== 'granted') {
    await Badge.requestPermissions();
  }

  await Badge.set({ count: 5 });
  await Badge.increase(); // 6
  await Badge.decrease(); // 5

  const { count } = await Badge.get();
  console.log('Badge count:', count);

  await Badge.clear(); // 0
}
```

## API at a glance

| Method | Description |
| --- | --- |
| `get()` | Return the current app icon badge count `{ count }`. |
| `set(options)` | Set the app icon badge count (`count >= 0`; `0` clears the badge). |
| `increase()` | Increment the current badge count by `1`. |
| `decrease()` | Decrement the current badge count by `1` (clamped at `0`). |
| `clear()` | Clear the badge and reset the count to `0`. |
| `isSupported()` | Return `{ isSupported }` for the current platform or Android launcher. |
| `checkPermissions()` | Check `{ display }` permission state for badge / notification display. |
| `requestPermissions()` | Request `.badge` permission on iOS, `POST_NOTIFICATIONS` on Android 13+, or Web Notification permission. |
| `getPluginVersion()` | Return the native or web plugin version marker. |
