---
locale: en
---
# Using @capgo/capacitor-media-saver

Save photos, videos, and animated GIFs directly to the **iOS Camera Roll** (`PHPhotoLibrary`) and **Android Gallery** (`MediaStore` Scoped Storage with zero `WRITE_EXTERNAL_STORAGE` permission required on Android 10–16), organize assets into custom albums, and trigger clean browser downloads on Web.

For complete setup guides including iOS `Info.plist` keys and Android Scoped Storage notes, see the [Media Saver plugin documentation](/docs/plugins/media-saver/). Migrating from `@capacitor-community/media`? See the [Migration & Comparison Guide](/migrate/capacitor-media-saver/).

## Install

```bash
bun add @capgo/capacitor-media-saver
bunx cap sync
```

## Import

```typescript
import { MediaSaver } from '@capgo/capacitor-media-saver';
```

## Quick Start

```typescript
import { MediaSaver } from '@capgo/capacitor-media-saver';

// Request photo library permissions (granted automatically on Android 10+ Scoped Storage)
const status = await MediaSaver.checkPermissions();
if (status.photos !== 'granted' && status.photos !== 'limited') {
  await MediaSaver.requestPermissions();
}

// Create or reuse an album
const album = await MediaSaver.createAlbum({ name: 'My App' });

// Save a photo (supports file://, absolute path, content://, data URL, or plain base64)
const savedPhoto = await MediaSaver.savePhoto({
  path: 'data:image/png;base64,iVBORw0KGgo...',
  albumIdentifier: album.identifier,
  fileName: 'vacation-shot.png',
});

// Save a video
const savedVideo = await MediaSaver.saveVideo({
  path: 'file:///path/to/clip.mp4',
  albumIdentifier: album.identifier,
});

// Save an animated GIF while preserving multi-frame animation
const savedGif = await MediaSaver.saveGif({
  path: 'file:///path/to/animated.gif',
  fileName: 'funny.gif',
});

const { albums } = await MediaSaver.getAlbums();
console.log(savedPhoto.uri, savedVideo.uri, savedGif.uri, albums);
```

## API at a glance

| Method | Description |
| --- | --- |
| `savePhoto(options)` | Save a photo to iOS Camera Roll / Android Pictures (or download on Web). |
| `saveVideo(options)` | Save a video file to iOS Photos / Android Movies (or download on Web). |
| `saveGif(options)` | Save an animated GIF while preserving animation on iOS and Android. |
| `getAlbums()` | List available photo and video albums `{ albums }` on the device. |
| `createAlbum(options)` | Create a gallery album by `name` (or return the existing album). |
| `checkPermissions()` | Check the current `photos` permission status. |
| `requestPermissions()` | Request photo library permissions from the user. |
| `getPluginVersion()` | Return the native or web plugin version marker. |
