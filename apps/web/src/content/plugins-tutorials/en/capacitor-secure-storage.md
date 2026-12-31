---
locale: en
---
# Using @capgo/capacitor-secure-storage

Store sensitive tokens, session credentials, and encrypted key-value pairs natively in **iOS Keychain Services** (`Security` framework) and **Android Keystore** (`AES-256-GCM` with random 12-byte initialization vectors) — with zero dependency on deprecated `androidx.security:security-crypto`. Missing keys resolve cleanly to `{ value: null }` instead of throwing.

For complete setup guides and platform configuration, see the [Secure Storage plugin documentation](/docs/plugins/secure-storage/). Migrating from `@ionic-enterprise/secure-storage` or `@aparajita/capacitor-secure-storage`? See the [Migration & Comparison Guide](/migrate/capacitor-secure-storage/).

## Install

```bash
bun add @capgo/capacitor-secure-storage
bunx cap sync
```

`bunx cap sync` links the native iOS Keychain and Android Keystore implementations into your native projects. Run it again after every plugin upgrade.

## Import

```typescript
import { SecureStorage } from '@capgo/capacitor-secure-storage';
```

## Quick Start

```typescript
import { SecureStorage } from '@capgo/capacitor-secure-storage';

// Store an encrypted secret value
await SecureStorage.set({
  key: 'auth_token',
  value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
});

// Retrieve the value (returns { value: null } when the key does not exist)
const { value } = await SecureStorage.get({ key: 'auth_token' });
if (value !== null) {
  console.log('Loaded token');
}

// List all stored keys under the active prefix
const { keys } = await SecureStorage.keys();

// Delete a key or clear the entire prefix namespace
await SecureStorage.remove({ key: 'auth_token' });
await SecureStorage.clear();
```

## Namespaces & iOS Keychain Options

```typescript
import { SecureStorage } from '@capgo/capacitor-secure-storage';

// Configure a default namespace (used as kSecAttrService on iOS)
await SecureStorage.setKeyPrefix({ prefix: 'com.example.vault_' });
const { prefix } = await SecureStorage.getKeyPrefix();

// Override prefix, iCloud Keychain sync, and accessibility per call on iOS
await SecureStorage.set({
  key: 'refresh_token',
  value: 'secret-refresh-token',
  prefix: 'com.example.session_',
  sync: false,
  accessibility: 'afterFirstUnlockThisDeviceOnly',
});
```

## API at a glance

| Method | Description |
| --- | --- |
| `set(options)` | Store a string value securely under `key` with optional `prefix`, iOS `sync`, and iOS `accessibility`. |
| `get(options)` | Retrieve a stored string value; resolves to `{ value: null }` if the key does not exist. |
| `remove(options)` | Remove a stored key under the active or specified `prefix` (succeeds silently if absent). |
| `clear(options?)` | Remove all keys stored under the active or specified `prefix` / iOS Keychain service. |
| `keys(options?)` | List all keys stored under the active or specified `prefix` / iOS Keychain service. |
| `setKeyPrefix(options)` | Set the default key prefix (defaults to `'capgo_secure_storage_'`). |
| `getKeyPrefix()` | Return the currently configured default key prefix. |
| `getPluginVersion()` | Return the native or web plugin version marker. |
