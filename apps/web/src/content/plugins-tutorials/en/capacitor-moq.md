---
locale: en
---
# Using @capgo/capacitor-moq

Broadcast live camera and microphone from iOS and Android to any Media over QUIC (MoQ) relay, and watch it in the WebView with `@moq/watch`.

## Install

```bash
bun add @capgo/capacitor-moq
bunx cap sync
```

`bunx cap sync` copies the plugin's native code into your native projects. Run it again after every plugin upgrade.

## Import

```typescript
import { MoqBroadcaster } from '@capgo/capacitor-moq';
```

## API at a glance

| Method | Description |
| --- | --- |
| `listCameras` | Cameras with lens family (wide, ultra-wide, telephoto, multi) and zoom range. |
| `setCamera` | Switch camera, live during a broadcast. |
| `setZoom` / `setTorch` | Zoom and torch of the selected camera. |
| `startBroadcast` | Connect to the relay and publish at a path. |
| `stopBroadcast` | Stop publishing. |
| `setMuted` | Mute the microphone without stopping the track. |
| `getStats` | RTT, send bitrate, losses, track states. |
| `showPreview` / `hidePreview` | Native camera preview above the WebView. |

## Examples

### Go live with the ultra-wide lens

```typescript
await MoqBroadcaster.requestPermissions();
const { cameras } = await MoqBroadcaster.listCameras();
const backCameras = cameras.filter((c) => c.position === 'back');
const wide = backCameras.find((c) => c.lens === 'ultraWide') ?? backCameras[0] ?? cameras[0];

await MoqBroadcaster.startBroadcast({
  relayUrl: 'https://cdn.moq.dev/anon',
  path: 'match-42/cam-north',
  cameraId: wide.deviceId,
  video: { width: 1280, height: 720, bitrate: 2_500_000 },
});
```

### Several phones on one match

Give each phone its own path under the same prefix (`match-42/cam-north`, `match-42/cam-south`). Spectators choose an angle in `@moq/watch`.

### Show live stats

```typescript
setInterval(async () => {
  const stats = await MoqBroadcaster.getStats();
  console.log(stats.state, stats.rttMs, stats.sendBitrate, stats.video, stats.audio);
}, 2000);
```

## Learn more

- [Plugin documentation](/docs/plugins/moq/)
- [Getting started](/docs/plugins/moq/getting-started/)
- [GitHub repository](https://github.com/Cap-go/capacitor-moq/)
