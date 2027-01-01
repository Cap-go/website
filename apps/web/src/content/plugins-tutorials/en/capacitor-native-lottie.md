---
title: Using @capgo/capacitor-native-lottie
description: Play vector animations, particle bursts, and Lottie shape files natively in a transparent HTML canvas.
---

# Using @capgo/capacitor-native-lottie

Native Lottie renders animation away from the WebView main thread, then shows it in a transparent canvas you can place anywhere.

## Install

```bash
bun add @capgo/capacitor-native-lottie
bunx cap sync
```

Native Surface comes with it: `bunx cap sync` adds its native code on iOS and Android. Nothing else to install.

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Add it to a page

```typescript
import { defineNativeLottieElement } from '@capgo/capacitor-native-lottie';

defineNativeLottieElement();
```

```html
<native-lottie-canvas
  preset="success-check"
  alpha
  style="height: 240px"
></native-lottie-canvas>
```

## Control it from TypeScript

This uses a plain canvas instead of the custom element. Add one with a size:

```html
<canvas id="animation" style="width: 100%; height: 320px"></canvas>
```

```typescript
import { NativeLottie, NativeLottieSurface } from '@capgo/capacitor-native-lottie';

const canvas = document.querySelector<HTMLCanvasElement>('#animation')!;

const surface = new NativeLottieSurface(canvas, {
  preset: 'confetti-burst',
  alpha: true,
  loop: true,
});

await surface.start();
await NativeLottie.pause({ surfaceId: surface.surfaceId });
await NativeLottie.seek({ surfaceId: surface.surfaceId, progress: 0.5 });
await NativeLottie.play({ surfaceId: surface.surfaceId });

await surface.stop();
```

## Load a Lottie file

```typescript
const animationJson = await fetch('/animations/success.json').then((response) => response.text());

await NativeLottie.loadAnimation({
  surfaceId: surface.surfaceId,
  animationJson,
  loop: false,
  autoplay: true,
});
```

Shape layers, keyframed transforms, paths, fills, and strokes are supported. Expressions, raster images, and 3D camera layers are not, so test each file you plan to ship.

## Good to know

- This library is in beta. It supports a subset of the Lottie format.
- Stop surfaces that are no longer on screen. Each one uses a hardware encoder and decoder.
- Test on real devices, because encoder limits differ between phones.

## Useful links

- [Native Lottie docs](/docs/plugins/native-lottie/)
- [All Native Surface libraries](/libraries/)
- [Source on GitHub](https://github.com/Cap-go/capacitor-native-lottie/)
