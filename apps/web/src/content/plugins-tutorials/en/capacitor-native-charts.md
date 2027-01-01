---
title: Using @capgo/capacitor-native-charts
description: Draw dense line, area, bar, and candlestick charts natively in an HTML canvas with live ticks and pinch zoom.
---

# Using @capgo/capacitor-native-charts

Native Charts draws large and live datasets away from the WebView main thread. Users can scrub, zoom, and pan the result inside your page.

## Install

```bash
bun add @capgo/capacitor-native-charts
bunx cap sync
```

Native Surface comes with it: `bunx cap sync` adds its native code on iOS and Android. Nothing else to install.

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Add it to a page

```typescript
import { defineNativeChartsElement } from '@capgo/capacitor-native-charts';

defineNativeChartsElement();
```

```html
<native-charts-canvas
  chart-type="candlestick"
  accent="#22d3ee"
  demo-count="10000"
  style="height: 320px"
></native-charts-canvas>
```

## Control it from TypeScript

This uses a plain canvas instead of the custom element. Add one with a size:

```html
<canvas id="chart" style="width: 100%; height: 320px"></canvas>
```

```typescript
import { NativeChartsSurface } from '@capgo/capacitor-native-charts';

const canvas = document.querySelector<HTMLCanvasElement>('#chart')!;

const chart = new NativeChartsSurface(canvas, {
  chartType: 'area',
  accentHex: '#22d3ee',
  showGrid: true,
});

await chart.start();
await chart.setSeries({
  chartType: 'area',
  points: [151.2, 152.8, 153.6, 152.9, 153.1, 154.4, 153.8, 154.7].map((value) => ({ value })),
});
await chart.appendPoint({ value: 154.12 });
await chart.setViewport({ zoom: 4, panOffset: 1 });

await chart.stop();
```

## Stream candles

```typescript
await chart.appendPoint({
  value: 152.4,
  open: 151.8,
  high: 152.9,
  low: 151.5,
  close: 152.4,
});
```

`panOffset` goes from `0` for the oldest data to `1` for the newest.

## Good to know

- Charts start with sample data, even without `demo-count`. Call `setSeries` after `start()` to replace it with your own data before you append points. On Android, version 9.0.1 needs at least 8 points. A chart with 2 to 7 points crashes the app.
- Stop surfaces that are no longer on screen. Each one uses a hardware encoder and decoder.
- Test on real devices, because encoder limits differ between phones.

## Useful links

- [Native Charts docs](/docs/plugins/native-charts/)
- [All Native Surface libraries](/libraries/)
- [Source on GitHub](https://github.com/Cap-go/capacitor-native-charts/)
