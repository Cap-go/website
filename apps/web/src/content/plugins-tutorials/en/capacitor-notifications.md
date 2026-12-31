---
locale: en
---
# Using @capgo/capacitor-notifications

Send native iOS and Android push notifications from Capgo with user lookup, badges, foreground/open tracking, background callbacks, and silent Capgo live-update checks.

The plugin is built for the Capgo notification pipeline. Capgo stores platform credential metadata and campaign control data in Postgres, while active device state and delivery events are written to Cloudflare Analytics Engine.

## Install

Use the Capgo CLI for a guided setup. It works on Capacitor 9, Capacitor 8 (8.4.2 or newer) and Capacitor 7, and installs the plugin major that matches your app. Install your project dependencies first, so the CLI can detect your Capacitor version:

```bash
# npm
npx @capgo/cli@latest notifications setup com.example.app

# Bun
bunx @capgo/cli@latest notifications setup com.example.app
```

For a manual install, use the plugin major that matches your Capacitor major. Install with the package manager your project already uses, so its lockfile stays up to date.

With npm:

```bash
# Capacitor 9
npm install @capgo/capacitor-notifications@9 @capgo/capacitor-updater@9

# Capacitor 8 (8.4.2 or newer)
npm install @capgo/capacitor-notifications@8 @capgo/capacitor-updater@8

# Capacitor 7
npm install @capgo/capacitor-notifications@7 @capgo/capacitor-updater@7
```

With Bun:

```bash
# Capacitor 9
bun add @capgo/capacitor-notifications@9 @capgo/capacitor-updater@9

# Capacitor 8 (8.4.2 or newer)
bun add @capgo/capacitor-notifications@8 @capgo/capacitor-updater@8

# Capacitor 7
bun add @capgo/capacitor-notifications@7 @capgo/capacitor-updater@7
```

Then create the config and helper file without installing the packages again:

```bash
# npm
npx @capgo/cli@latest notifications setup com.example.app --no-install

# Bun
bunx @capgo/cli@latest notifications setup com.example.app --no-install
```

## Configure

```typescript
import { CapgoNotifications } from '@capgo/capacitor-notifications'

await CapgoNotifications.configure({
  appId: 'com.example.app',
  autoUpdater: true,
  updateInstallMode: 'next',
})
```

## Register A Signed User

Mint `identityProof` from your backend with `POST /notifications/recipients/proof`, then register the device after your own login succeeds.

```typescript
await CapgoNotifications.register({
  externalId: 'customer-user-123',
  identityProof,
  tags: ['paid'],
  attributes: { plan: 'team' },
  consent: true,
})
```

## Listen For Events

```typescript
await CapgoNotifications.addListener('notificationReceived', (notification) => {
  console.log('Received', notification)
})

await CapgoNotifications.addListener('notificationOpened', (event) => {
  console.log('Opened', event.notification.id)
})

await CapgoNotifications.addListener('backgroundNotification', async (event) => {
  try {
    console.log('Background payload', event.notification.data)
  } finally {
    await event.finish()
  }
})
```

## iOS Setup

Enable **Push Notifications** and **Background Modes > Remote notifications** in Xcode.

Forward remote notifications from `ios/App/App/AppDelegate.swift`:

```swift
func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
    NotificationCenter.default.post(name: Notification.Name("CapgoNotificationsRemoteNotification"), object: userInfo)
    completionHandler(.newData)
}
```

## Android Setup

Run `npx cap sync android`, configure Android platform credentials in Capgo, request notification permission on Android 13+, and test on a device or emulator with Google Play services.

## Debugging Checklist

- Run `npx` or `bunx @capgo/cli@latest notifications setup com.example.app` from the folder that contains `capacitor.config.*`.
- If setup stops because `src/capgo-notifications.ts` already exists, nothing was installed or updated. Save your edits to that file, rerun the same command with `--force` added, then reapply your edits. If you use a custom API server, also pass its URL with `--server-url`, or the rerun resets it to the default.
- Search the recipient in Capgo by external customer ID.
- Confirm the device has platform `android` or `ios` and permission is granted.
- Add temporary listeners for `registrationChanged`, `notificationReceived`, `notificationOpened`, and `backgroundNotification`.
- Send a test notification from the dashboard.
- Check stats for queued, sent, received, and opened events.
- For silent update checks, verify `@capgo/capacitor-updater` is installed and `autoUpdater` is enabled.

## Full Reference

- Docs: /docs/plugins/notifications/
- Debugging: /docs/plugins/notifications/debugging/
- Source: https://github.com/Cap-go/capgo/tree/main/packages/capacitor-notifications/

## Keep going from Using @capgo/capacitor-notifications

If you are using **Using @capgo/capacitor-notifications** to plan native push messaging, connect it with [@capgo/capacitor-notifications](/docs/plugins/notifications/) for the implementation detail, [Debugging](/docs/plugins/notifications/debugging/) for troubleshooting, [@capgo/capacitor-updater](/docs/plugins/updater/) for silent update checks, and [Capgo Plugin Directory](/plugins/) for other native plugins.
