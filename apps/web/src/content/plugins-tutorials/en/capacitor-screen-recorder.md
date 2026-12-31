---
locale: en
---
# Using @capgo/capacitor-screen-recorder

Capacitor Screen Recorder Plugin for recording the device screen. Allows you to capture video recordings of the screen with optional audio.

## Install

```bash
bun add @capgo/capacitor-screen-recorder
bunx cap sync
```

## What This Plugin Exposes

- `start` - Start recording the device screen.
- `stop` - Stop the current screen recording and get the saved file URL (`{ url }`, plugin 9.1.0 or newer).
- `getCaptureState` and `captureStateChanged` - Detect when the OS records or mirrors the screen (iOS, Android 15+).

## Example Usage

### `start`

Start recording the device screen.

```typescript
import { ScreenRecorder } from '@capgo/capacitor-screen-recorder';

// Start recording without audio
await ScreenRecorder.start();

// Start recording with audio
await ScreenRecorder.start({ recordAudio: true });
```

### `stop`

Stop the current screen recording. Resolves with `{ url }`, the local URI of the saved file. The `url` result requires plugin 9.1.0 or newer.

```typescript
import { ScreenRecorder } from '@capgo/capacitor-screen-recorder';

const { url } = await ScreenRecorder.stop();
console.log('Recording saved to gallery', url);
```

### Detect screen capture

Hide sensitive content while the OS records the screen. Requires plugin 9.2.0 or newer. On Android 15+ only OS-detected recordings are reported; mirroring tools such as scrcpy may be missed.

```typescript
import { Capacitor } from '@capacitor/core';
import { ScreenRecorder } from '@capgo/capacitor-screen-recorder';

if (Capacitor.getPlatform() !== 'web') {
  let gotEvent = false;
  await ScreenRecorder.addListener('captureStateChanged', ({ isCaptured }) => {
    gotEvent = true;
    console.log('Capture changed:', isCaptured);
  });

  const { isCaptured } = await ScreenRecorder.getCaptureState();
  if (!gotEvent) {
    console.log('Captured now:', isCaptured);
  }
}
```

Guide: [Detect screen capture](/docs/plugins/screen-recorder/capture-state/)

## Full Reference

- GitHub: https://github.com/Cap-go/capacitor-screen-recorder/
- Docs: /docs/plugins/screen-recorder/

## Keep going from Using @capgo/capacitor-screen-recorder

If you are using **Using @capgo/capacitor-screen-recorder** to plan native media and interface behavior, connect it with [@capgo/capacitor-screen-recorder](/docs/plugins/screen-recorder/) for the implementation detail in @capgo/capacitor-screen-recorder, [Getting Started](/docs/plugins/screen-recorder/getting-started/) for the implementation detail in Getting Started, [Using @capgo/capacitor-live-activities](/plugins/capacitor-live-activities/) for the native capability in Using @capgo/capacitor-live-activities, [@capgo/capacitor-live-activities](/docs/plugins/live-activities/) for the implementation detail in @capgo/capacitor-live-activities, and [Using @capgo/capacitor-video-player](/plugins/capacitor-video-player/) for the native capability in Using @capgo/capacitor-video-player.
