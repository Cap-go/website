---
locale: en
---
# Using @capgo/capacitor-ocr

Run **100% offline, on-device OCR text recognition** in Capacitor 9 using **Apple Vision** (`VNRecognizeTextRequest`, zero third-party pods) on iOS and **16 KB page-size safe Google ML Kit** (`com.google.mlkit:text-recognition:16.0.1`) on Android — returning structured `blocks`, `lines`, `elements`, confidence scores, and unified top-left pixel `boundingBox` coordinates.

For complete setup guides including Android non-Latin scripts and receipt or passport workflows, see the [OCR plugin documentation](/docs/plugins/ocr/). Migrating from `@capacitor-mlkit/text-recognition`? See the [Migration & Comparison Guide](/migrate/capacitor-ocr/).

## Install

```bash
bun add @capgo/capacitor-ocr
bunx cap sync
```

## Import

```typescript
import { Ocr } from '@capgo/capacitor-ocr';
```

## Quick Start

```typescript
import { Ocr } from '@capgo/capacitor-ocr';

const { supported } = await Ocr.isSupported();
if (supported) {
  const result = await Ocr.recognizeText({
    path: '/path/to/receipt.jpg',
    recognitionLevel: 'accurate',
    languages: ['en-US'],
    usesLanguageCorrection: true,
    script: 'latin',
  });

  console.log('Recognized text:', result.text);

  for (const block of result.blocks) {
    for (const line of block.lines) {
      console.log(line.text, line.confidence, line.boundingBox);
    }
  }
}
```

## Base64 & Machine-Readable Text

```typescript
import { Ocr } from '@capgo/capacitor-ocr';

// Disable language correction on iOS for machine-readable zones, serial numbers, or SKUs
const result = await Ocr.recognizeText({
  base64: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ...',
  recognitionLevel: 'accurate',
  usesLanguageCorrection: false,
});

const { languages } = await Ocr.getSupportedLanguages({ recognitionLevel: 'accurate' });
console.log(result.text, languages);
```

## API at a glance

| Method | Description |
| --- | --- |
| `recognizeText(options)` | Run offline on-device OCR on an image from `path` (file path, `file://`, `content://`) or `base64`. |
| `getSupportedLanguages(options?)` | Return BCP-47 language codes supported by the native on-device OCR engine. |
| `isSupported()` | Return `{ supported }` (`true` on iOS and Android, `false` on Web). |
| `getPluginVersion()` | Return the native or web plugin version marker. |
