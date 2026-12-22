---
locale: en
---
# Using @capgo/capacitor-android-restore-credentials

Meet Google Play's April 2027 **Zero-Tap Sign-In** restoration requirement in Capacitor 8 & 9 using **Android Credential Manager Restore Credentials** — with automatic `E2eeUnavailableException` fallback, `noBackupFilesDir` sync and write-ahead pending-clear markers, optional `largeBlob` session-token restoration (no WebAuthn server needed), and a Tier 1 `BackupAgent` helper.

Works alongside any authentication method (email/password, OTP, OAuth, SSO, passkeys, or custom JWT) with no Social Login SDK and no `assetlinks.json` required. For complete setup guides including `BackupAgent.onRestoreFinished()` and backend verification rules, see the [Android Restore Credentials plugin documentation](/docs/plugins/android-restore-credentials/).

> **Platform note:** Restore Credentials is **Android-only** at runtime (Android 9+ with Google Play services). Always gate calls with `isSupported()` — on iOS and web, `isSupported()` resolves `{ supported: false, largeBlobSupported: false }`, while Android-only methods reject.

## Install

```bash
# Capacitor 9 (npm dist-tag: latest)
bun add @capgo/capacitor-android-restore-credentials

# Capacitor 8 (npm dist-tag: lts-v8)
bun add @capgo/capacitor-android-restore-credentials@^8.0.0

bunx cap sync
```

## Import

```typescript
import { AndroidRestoreCredentials } from '@capgo/capacitor-android-restore-credentials';
```

## Quick Start (WebAuthn Path)

```typescript
import { AndroidRestoreCredentials } from '@capgo/capacitor-android-restore-credentials';

// 1. On startup when no local session exists: try unauthenticated restore first
async function tryRestoreSession() {
  const { supported } = await AndroidRestoreCredentials.isSupported();
  if (!supported) return false;

  const requestOptionsJson = await fetchUnauthenticatedRequestOptionsFromServer();
  const restored = await AndroidRestoreCredentials.getRestoreCredential({
    requestJson: requestOptionsJson,
  });

  if (!restored.hasCredential || !restored.responseJson) return false;

  const verifyResponse = await verifyRestoreAssertionOnServer(restored.responseJson);
  if (verifyResponse.status === 401) {
    await clearRestoreCredentialSafely();
    return false;
  }
  return verifyResponse.ok;
}

async function clearRestoreCredentialSafely() {
  const { supported } = await AndroidRestoreCredentials.isSupported();
  if (!supported) return;

  try {
    // Clear synced first so a failed clearRestoreCredential() never blocks future registration.
    await AndroidRestoreCredentials.setSyncMarker({ synced: false });
  } catch (err) {
    console.warn('Failed to clear Android restore sync marker', err);
  }

  try {
    await AndroidRestoreCredentials.clearRestoreCredential({
      clearActiveCredentialState: true,
      clearSyncMarker: true,
    });
  } catch (err) {
    // On CLEAR_FAILED, the write-ahead pendingClear marker still suppresses retrieval.
    console.warn('Failed to clear Android restore credential', err);
  }
}

// 2. Only when the user has an authenticated session and !synced: register a restore key
async function registerRestoreKey() {
  const { supported } = await AndroidRestoreCredentials.isSupported();
  if (!supported) return;

  const { synced } = await AndroidRestoreCredentials.getSyncMarker();
  if (synced) return;

  const creationOptionsJson = await fetchCreationOptionsFromServer();
  const created = await AndroidRestoreCredentials.createRestoreCredential({
    requestJson: creationOptionsJson,
    isCloudBackupEnabled: true,
  });

  await verifyAndStoreRestoreKeyOnServer(created.responseJson);
  await AndroidRestoreCredentials.setSyncMarker({ synced: true });
}

// 3. Call on sign-out or remote session invalidation (dual clear + pendingClear marker)
async function signOut() {
  await clearRestoreCredentialSafely();
}
```

## Quick Start (`largeBlob` Token Restore — No WebAuthn Server)

Requires Google Play services `264300000` (v26.43)+:

```typescript
import { AndroidRestoreCredentials } from '@capgo/capacitor-android-restore-credentials';

async function saveSessionForDeviceMigration(userId: string, userName: string, refreshToken: string) {
  const support = await AndroidRestoreCredentials.isSupported();
  if (!support.largeBlobSupported) return;

  const created = await AndroidRestoreCredentials.createLocalRestoreCredential({
    rpName: 'My App',
    userId,
    userName,
  });

  if (created.largeBlobSupported) {
    const written = await AndroidRestoreCredentials.writeLargeBlob({
      data: JSON.stringify({ refreshToken }),
    });
    if (written.written) {
      await AndroidRestoreCredentials.setSyncMarker({ synced: true });
    }
  }
}

// On the new device (when no local session exists):
async function restoreSessionFromLargeBlob() {
  const support = await AndroidRestoreCredentials.isSupported();
  if (!support.supported || !support.largeBlobSupported || !support.isDeviceSecure) return false;

  const blob = await AndroidRestoreCredentials.readLargeBlob();
  if (!blob.hasCredential || !blob.data) return false;

  const { refreshToken } = JSON.parse(blob.data);
  const res = await exchangeRefreshTokenWithBackend(refreshToken);
  if (res.status === 401) {
    // Uses clearRestoreCredentialSafely() from above.
    await clearRestoreCredentialSafely();
    return false;
  }
  return res.ok;
}
```

## API at a glance

| Method | Description |
| --- | --- |
| `isSupported()` | Check Android API 28+, GMS version (`242200000`+ / `264300000`+), and `isDeviceSecure`. |
| `createRestoreCredential(options)` | Create a restore key from WebAuthn creation JSON with automatic D2D fallback. |
| `createLocalRestoreCredential(options)` | Create a local restore key negotiating `largeBlob` support without a WebAuthn server. |
| `getRestoreCredential(options)` | Silently retrieve a restore key from WebAuthn request JSON. |
| `writeLargeBlob(options)` | Write up to 16 KiB of UTF-8 or unpadded Base64URL data to `largeBlob`. |
| `readLargeBlob(options?)` | Read the stored `largeBlob` payload with a local challenge. |
| `clearRestoreCredential(options?)` | Perform a dual clear with a write-ahead pending-clear marker. |
| `getSyncMarker()` | Read `synced` and `pendingClear` state from `Context.getNoBackupFilesDir()`. |
| `setSyncMarker(options)` | Set or remove the local non-backed-up `synced` marker. |
| `getPluginVersion()` | Return the native or web plugin version marker. |

## Related Capgo Plugins

- [@capgo/capacitor-social-login](/docs/plugins/social-login/) — Full-suite Google, Apple, Facebook, Twitter/X, Telegram, LinkedIn, TikTok, and OAuth2 login.
- [@capgo/capacitor-passkey](/docs/plugins/passkey/) — Cross-platform WebAuthn passkeys with a `navigator.credentials` shim.
- [@capgo/capacitor-oauth](/docs/plugins/oauth/) — Lightweight generic OAuth 2.0 & OIDC (PKCE S256) login.
- [@capgo/capacitor-native-biometric](/docs/plugins/native-biometric/) — Biometric step-up verification after silent `uv = false` restore.
- [@capgo/capacitor-persistent-account](/docs/plugins/persistent-account/) — Same-device reinstall account persistence.
- Browse all plugins in the [Capgo plugin directory](/plugins/).
