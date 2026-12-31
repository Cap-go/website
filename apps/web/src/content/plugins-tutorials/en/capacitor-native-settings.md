---
locale: en
---
# Using @capgo/capacitor-native-settings

Open native **iOS** and **Android** system settings screens directly from your Capacitor 9 app with full TypeScript enums (`AndroidSettings` with 47 system destinations and `IOSSettings`). On iOS, the plugin uses exclusively Apple's public `UIApplication.openSettingsURLString` and `UIApplication.openNotificationSettingsURLString` (iOS 16+) constants to avoid App Store Guideline 2.5.2 rejections.

For complete setup guides and platform behavior notes, see the [Native Settings plugin documentation](/docs/plugins/native-settings/). Migrating from `capacitor-native-settings`? See the [Migration & Comparison Guide](/migrate/capacitor-native-settings/).

## Install

```bash
bun add @capgo/capacitor-native-settings
bunx cap sync
```

## Import

```typescript
import { AndroidSettings, IOSSettings, NativeSettings } from '@capgo/capacitor-native-settings';
```

## Quick Start

```typescript
import { AndroidSettings, IOSSettings, NativeSettings } from '@capgo/capacitor-native-settings';

// Cross-platform: open app notification settings on Android and iOS 16+
const { status } = await NativeSettings.open({
  optionAndroid: AndroidSettings.AppNotification,
  optionIOS: IOSSettings.AppNotification,
});

console.log('Settings launched:', status);

// Android-only: open Wi-Fi settings directly
await NativeSettings.openAndroid({
  option: AndroidSettings.Wifi,
});

// iOS-only: open this app's page in the iOS Settings app
await NativeSettings.openIOS({
  option: IOSSettings.App,
});
```

## API at a glance

| Method | Description |
| --- | --- |
| `open(options)` | Open the platform-appropriate settings screen using `{ optionAndroid, optionIOS }`. Returns `{ status: boolean }`. |
| `openAndroid(options)` | Open an Android system settings screen via `AndroidSettings` (unimplemented on iOS, `{ status: false }` on Web). |
| `openIOS(options)` | Open an iOS settings destination via `IOSSettings` using App Store-safe public URLs (unimplemented on Android, `{ status: false }` on Web). |
| `getPluginVersion()` | Return the native or web plugin version string. |
