---
locale: en
---
# Using @capgo/capacitor-file-opener

Open local PDFs, Office documents, images, videos, archives, and APKs natively in Capacitor 9 using **iOS QuickLook / Open In** (`UIDocumentInteractionController` + `UniformTypeIdentifiers`), **Android `FileProvider` + `Intent.ACTION_VIEW` / `Intent.createChooser`**, and browser tabs on Web.

For complete setup guides including Android `FileProvider` configuration, see the [File Opener plugin documentation](/docs/plugins/file-opener/). Migrating from `@capacitor-community/file-opener`? See the [Migration & Comparison Guide](/migrate/capacitor-file-opener/).

## Install

```bash
bun add @capgo/capacitor-file-opener
bunx cap sync
```

## Import

```typescript
import { FileOpener } from '@capgo/capacitor-file-opener';
```

## Quick Start

```typescript
import { FileOpener } from '@capgo/capacitor-file-opener';

// Open a local PDF in the default viewer (QuickLook on iOS, ACTION_VIEW on Android)
await FileOpener.open({
  filePath: 'file:///path/to/invoice.pdf',
  contentType: 'application/pdf',
});

// Auto-detect MIME type from extension and show the system app chooser
await FileOpener.open({
  filePath: '/path/to/report.docx',
  openWithDefault: false,
  chooserPosition: { x: 160, y: 240 },
});
```

## API at a glance

| Method | Description |
| --- | --- |
| `open(options)` | Open a local file path, `file://` URL, Android `content://` URI, or Web URL in the default viewer or app chooser (`filePath`, optional `contentType`, `openWithDefault`, iOS `chooserPosition`). |
| `getPluginVersion()` | Return the native or web plugin version string. |
