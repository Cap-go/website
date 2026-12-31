---
title: Using @capgo/capacitor-native-surface
description: Render native camera, map, video, and GPU views inside a normal HTML canvas, or place a real native view in the page.
---

# Using @capgo/capacitor-native-surface

Native Surface draws native content inside your web page. The other libraries in this family are built on it, and you can use it directly to stream your own native renderer.

## Install

```bash
npm install @capgo/capacitor-native-surface
npx cap sync
```

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Add it to a page

```typescript
import { defineNativeSurfaceElement } from '@capgo/capacitor-native-surface';

defineNativeSurfaceElement();
```

```html
<native-surface producer="demo-metal" fps="60" alpha style="height: 320px"></native-surface>
```

## Control it from TypeScript

This uses a plain canvas instead of the custom element. Add one with a size:

```html
<canvas id="surface" style="width: 100%; height: 320px"></canvas>
```

```typescript
import { NativeSurfaceClient } from '@capgo/capacitor-native-surface';

const canvas = document.querySelector<HTMLCanvasElement>('#surface')!;

const surface = new NativeSurfaceClient(canvas, {
  producer: 'demo-metal',
  fps: 60,
  alpha: true,
  onTelemetry: ({ fps, webDecodeMs }) => console.log(fps, webDecodeMs),
  onError: (error) => console.error(error),
});

await surface.start();

// Always stop a surface when its page or component goes away.
await surface.stop();
```

## Choose a mode

| | Mode A: canvas stream | Mode B: native view |
| --- | --- | --- |
| Use it for | Camera, maps, shaders, 3D, charts, animation | Ads, DRM video, and SDKs that forbid capture |
| What the page gets | Frames drawn in a `canvas` | The real `UIView` or Android `View`, aligned to an element |
| Transparency | Yes, with `alpha` | Depends on the native view |
| HTML on top | Yes | Depends on placement |

## Place a real native view

```typescript
import { NativeViewController } from '@capgo/capacitor-native-surface';

const slot = document.querySelector<HTMLElement>('#native-slot')!;

const view = new NativeViewController(slot, {
  viewType: 'demo-native-glass',
  placement: 'same-layer',
});

const placement = await view.mount();
console.log(placement); // the placement the platform actually used

await view.unmount();
```

`placement` accepts `same-layer`, `overlay`, or `underlay`. The platform can pick a different one, so read the returned value.

## Add your own renderer

Any Capacitor plugin can register a producer from its `load()` method, then open it by name from JavaScript.

```swift
#if canImport(CapgoNativeSurfaceCore)
import CapgoNativeSurfaceCore
#elseif canImport(CapgoCapacitorNativeSurface)
import CapgoCapacitorNativeSurface
#endif

final class MyMetalProducer: NativeSurfaceProducer {
    let producerType = "my-metal-effect"

    func start(config: NativeSurfaceConfig, sink: NativeSurfaceSink) throws {
        // Push each CVPixelBuffer to sink.pushPixelBuffer(...)
    }

    func stop() {}
    func handleInput(_ event: SurfaceInputEvent) {}
}

NativeSurfaceRegistry.shared.registerProducer(type: "my-metal-effect") {
    MyMetalProducer()
}
```

```kotlin
import app.capgo.nativesurface.core.NativeSurfaceRegistry

NativeSurfaceRegistry.registerProducer("my-metal-effect") { MySurfaceProducer() }
```

## Good to know

- Desktop browsers show a preview renderer for the built-in demo. Test native producers on a device.
- Stop surfaces that are no longer on screen. Each one uses a hardware encoder and decoder.
- Test on real devices, because encoder limits differ between phones.

## Useful links

- [Native Surface docs](/docs/plugins/native-surface/)
- [All Native Surface libraries](/libraries/)
- [Source on GitHub](https://github.com/Cap-go/capacitor-native-surface/)
