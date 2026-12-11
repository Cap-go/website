---
locale: en
---
# Using @capgo/capacitor-app-update

Detect newer native store releases and drive upgrades in Capacitor 9 with **Google Play In-App Updates** (both blocking immediate and background flexible flows with download progress events) on Android and **Apple App Store version checks & redirects** on iOS.

For complete setup guides and how native store updates pair with Capgo Live Updates (`@capgo/capacitor-updater`), see the [App Update plugin documentation](/docs/plugins/app-update/). Migrating from `@capawesome/capacitor-app-update`? See the [Migration & Comparison Guide](/migrate/capacitor-app-update/).

## Install

```bash
bun add @capgo/capacitor-app-update
bunx cap sync
```

## Import

```typescript
import { Capacitor } from '@capacitor/core';
import {
  AppUpdate,
  AppUpdateAvailability,
  AppUpdateResultCode,
  FlexibleUpdateInstallStatus,
} from '@capgo/capacitor-app-update';
```

## Check for Updates & Prompt Users

```typescript
const info = await AppUpdate.getAppUpdateInfo({ country: 'US' });

if (info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE) {
  if (Capacitor.getPlatform() === 'android' && info.immediateUpdateAllowed) {
    await AppUpdate.performImmediateUpdate();
  } else {
    await AppUpdate.openAppStore();
  }
}
```

## Android Flexible Update with Progress

```typescript
const info = await AppUpdate.getAppUpdateInfo();

if (info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE && info.flexibleUpdateAllowed) {
  const listener = await AppUpdate.addListener('onFlexibleUpdateStateChange', async (state) => {
    if (state.installStatus === FlexibleUpdateInstallStatus.DOWNLOADING) {
      console.log(`Downloading: ${state.bytesDownloaded ?? 0} / ${state.totalBytesToDownload ?? 0}`);
    } else if (state.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
      await AppUpdate.completeFlexibleUpdate();
      await listener.remove();
    }
  });

  const result = await AppUpdate.startFlexibleUpdate();
  if (result.code !== AppUpdateResultCode.OK) {
    await listener.remove();
  }
}
```

## API at a glance

| Method | Description |
| --- | --- |
| `getAppUpdateInfo(options?)` | Query Google Play In-App Updates (Android) or Apple iTunes Lookup API (iOS) for update availability. |
| `openAppStore(options?)` | Open the app listing in Google Play Store or Apple App Store. |
| `performImmediateUpdate()` | Launch a blocking Google Play immediate in-app update on Android (call `getAppUpdateInfo()` first). |
| `startFlexibleUpdate()` | Launch a background Google Play flexible update on Android (call `getAppUpdateInfo()` first). |
| `completeFlexibleUpdate()` | Trigger installation of a downloaded Android flexible update. |
| `addListener('onFlexibleUpdateStateChange', fn)` | Track download progress and install status during an Android flexible update. |
| `removeAllListeners()` | Remove all registered listeners for this plugin. |
| `getPluginVersion()` | Return the native or web plugin version string. |
