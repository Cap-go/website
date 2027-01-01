---
title: Using @capgo/capacitor-native-3d
description: Show native 3D models in an HTML canvas with orbit, zoom, live materials, and a transparent background.
---

# Using @capgo/capacitor-native-3d

Native 3D shows a model as part of your page. Users drag to orbit and pinch to zoom, while your HTML stays behind and on top of it.

## Install

```bash
bun add @capgo/capacitor-native-3d
bunx cap sync
```

Native Surface comes with it: `bunx cap sync` adds its native code on iOS and Android. Nothing else to install.

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Add it to a page

```typescript
import { defineNative3DElement } from '@capgo/capacitor-native-3d';

defineNative3DElement();
```

```html
<native-3d-canvas
  model="metallic-torus"
  metalness="0.85"
  roughness="0.18"
  color="#38bdf8"
  alpha
  style="height: 360px"
></native-3d-canvas>
```

## Control it from TypeScript

This uses a plain canvas instead of the custom element. Add one with a size:

```html
<canvas id="model" style="width: 100%; height: 320px"></canvas>
```

```typescript
import { Native3D, Native3DSurface } from '@capgo/capacitor-native-3d';

const canvas = document.querySelector<HTMLCanvasElement>('#model')!;

const surface = new Native3DSurface(canvas, {
  model: 'crystal-icosahedron',
  alpha: true,
  metalness: 0.9,
  roughness: 0.12,
  colorHex: '#a855f7',
});

await surface.start();

await Native3D.setCamera({
  surfaceId: surface.surfaceId,
  yaw: 0.8,
  pitch: 0.35,
  distance: 3.4,
});

await surface.stop();
```

## Load your own model

```typescript
await Native3D.loadModel({
  surfaceId: surface.surfaceId,
  url: localFileUrl,
  autoRotate: true,
});
```

`url` must point to a local file. Download remote models to app storage first.

## Good to know

- iOS renders with SceneKit and Metal. This library is a model viewer. It does not replace a game engine or an AR session.
- Stop surfaces that are no longer on screen. Each one uses a hardware encoder and decoder.
- Test on real devices, because encoder limits differ between phones.

## Useful links

- [Native 3D docs](/docs/plugins/native-3d/)
- [All Native Surface libraries](/libraries/)
- [Source on GitHub](https://github.com/Cap-go/capacitor-native-3d/)
