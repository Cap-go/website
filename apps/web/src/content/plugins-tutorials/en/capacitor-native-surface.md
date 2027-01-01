---
title: Using @capgo/capacitor-native-surface
description: Render native camera, map, video, and GPU views inside a normal HTML canvas, or place a real native view in the page.
---

# Using @capgo/capacitor-native-surface

Native Surface draws native content inside your web page. The libraries in this family and several Capgo plugins are built on it. You do not install it in your app: a library brings it, and a plugin turns it on with a config option.

## How to get it

### Use a library

Each Native Surface library brings it. Install the library and sync:

```bash
bun add @capgo/capacitor-native-shader
bunx cap sync
```

`bunx cap sync` adds the Native Surface native code on iOS and Android. The same goes for [Native 3D](/docs/plugins/native-3d/), [Native Popup](/docs/plugins/native-popup/), [Native Charts](/docs/plugins/native-charts/), and [Native Lottie](/docs/plugins/native-lottie/).

### Turn it on in a plugin

Plugins that support it have a `nativeSurface` option. Set it in `capacitor.config.ts`, for example for Camera Preview:

```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  plugins: {
    CameraPreview: {
      nativeSurface: true,
    },
  },
};

export default config;
```

Then run `bunx cap sync`. The sync adds the native code for you on iOS (Swift Package Manager) and Android.

| Plugin | Config key |
| --- | --- |
| Camera Preview | `CameraPreview` |
| Barcode Scanner | `BarcodeScanner` |
| Ricoh360 Camera | `Ricoh360Camera` |
| Native Map | `NativeMap` |
| Video Player | `VideoPlayer` |
| IVS Player | `CapacitorIvsPlayer` |
| YouTube Player | `YoutubePlayer` |
| Twilio Video | `CapacitorTwilioVideo` |
| AdMob | `AdMobPlus` |
| PDF Viewer | `PdfViewer` |
| Native Loader | `NativeLoader` |
| Date Picker | `DatePicker` |

Each plugin's docs show its canvas or native-view API.

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Choose a mode

| | Mode A: canvas stream | Mode B: native view |
| --- | --- | --- |
| Use it for | Camera, maps, shaders, 3D, charts, animation | Ads, DRM video, and SDKs that forbid capture |
| What the page gets | Frames drawn in a `canvas` | The real `UIView` or Android `View`, aligned to an element |
| Transparency | Yes, with `alpha` | Depends on the native view |
| HTML on top | Yes | Depends on placement |

In Mode B, the native view uses a placement: `same-layer`, `overlay`, or `underlay`. The platform can pick a different one than the plugin asked for, so check the placement the plugin reports on the device before you put an HTML header or modal over a native view.

## Add your own renderer (plugin authors)

This part is for plugin authors, not app code. A Capacitor plugin can depend on Native Surface and register a producer from its `load()` method. Apps then open it by name from JavaScript.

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
