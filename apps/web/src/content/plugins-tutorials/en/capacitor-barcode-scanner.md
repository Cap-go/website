---
locale: en
---
# Using @capgo/capacitor-barcode-scanner

Scan 1D and 2D barcodes and QR codes natively in Capacitor 9 using **Apple AVFoundation + Vision** on iOS (zero third-party CocoaPods binaries) and **Google Play Services Code Scanner + 16 KB page-size safe ML Kit** on Android, plus static image barcode decoding on iOS, Android, and Web (`BarcodeDetector`).

For complete setup guides and platform configuration, see the [Barcode Scanner plugin documentation](/docs/plugins/barcode-scanner/). Migrating from `@capacitor-mlkit/barcode-scanning` or an older scanner plugin? See the [Migration & Comparison Guide](/migrate/capacitor-barcode-scanner/).

## Install

```bash
bun add @capgo/capacitor-barcode-scanner
bunx cap sync
```

Remember to add `NSCameraUsageDescription` to `ios/App/App/Info.plist` for iOS camera access.

## Import

```typescript
import { BarcodeFormat, BarcodeScanner } from '@capgo/capacitor-barcode-scanner';
```

## Quick Start: Live Camera Scan

```typescript
import { BarcodeFormat, BarcodeScanner } from '@capgo/capacitor-barcode-scanner';

export async function scanQrCode() {
  const { supported } = await BarcodeScanner.isSupported();
  if (!supported) {
    throw new Error('Barcode scanning is not supported on this device.');
  }

  const permissions = await BarcodeScanner.requestPermissions();
  if (permissions.camera !== 'granted') {
    await BarcodeScanner.openSettings();
    return;
  }

  const { barcodes } = await BarcodeScanner.scan({
    formats: [BarcodeFormat.QR_CODE, BarcodeFormat.EAN_13, BarcodeFormat.CODE_128],
    lensFacing: 'back',
    autoZoom: true,
  });

  console.log('Detected barcodes:', barcodes);
}
```

## Decode Barcodes from an Image & Torch Control

```typescript
import { BarcodeFormat, BarcodeScanner } from '@capgo/capacitor-barcode-scanner';

// Decode from a file path, URI, or base64 image payload
const { barcodes } = await BarcodeScanner.readBarcodesFromImage({
  path: 'file:///path/to/ticket.png',
  formats: [BarcodeFormat.QR_CODE],
});

// Control camera torch on supported devices
const { available } = await BarcodeScanner.isTorchAvailable();
if (available) {
  await BarcodeScanner.enableTorch();
  await BarcodeScanner.disableTorch();
}
```

## API at a glance

| Method | Description |
| --- | --- |
| `scan(options?)` | Open the full-screen native camera scanner UI and resolve with detected `barcodes`. |
| `readBarcodesFromImage(options)` | Decode barcodes from a local file `path` / URI or `base64` image string. |
| `isSupported()` | Check whether barcode scanning is supported on the current device or browser. |
| `isTorchAvailable()` | Check whether the device has a controllable camera torch / flashlight. |
| `enableTorch()` | Turn on the camera torch / flashlight. |
| `disableTorch()` | Turn off the camera torch / flashlight. |
| `toggleTorch()` | Toggle the camera torch / flashlight state. |
| `checkPermissions()` | Check the current `camera` permission state. |
| `requestPermissions()` | Request camera permission from the user. |
| `openSettings()` | Open app settings so the user can manually grant camera permission. |
| `getPluginVersion()` | Return the native or web plugin version marker. |
