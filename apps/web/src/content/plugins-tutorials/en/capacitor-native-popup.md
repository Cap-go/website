---
title: Using @capgo/capacitor-native-popup
description: Render native glass cards, popovers, menus, action sheets, and alerts inside your page with tappable actions.
---

# Using @capgo/capacitor-native-popup

Native Popup puts real UIKit and Android UI in your layout. Your code receives an event when someone taps an action.

## Install

```bash
bun add @capgo/capacitor-native-popup
bunx cap sync
```

Native Surface comes with it: `bunx cap sync` adds its native code on iOS and Android. Nothing else to install.

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Add it to a page

```typescript
import { defineNativePopupElement } from '@capgo/capacitor-native-popup';

defineNativePopupElement();
```

```html
<native-popup-canvas
  popup-style="glass-card"
  popup-title="Update ready"
  message="Restart to use the new version."
  theme="dark"
  alpha
  style="height: 340px"
></native-popup-canvas>
```

## Control it from TypeScript

This uses a plain canvas instead of the custom element. Add one with a size:

```html
<canvas id="popup" style="width: 100%; height: 320px"></canvas>
```

```typescript
import { NativePopupSurface } from '@capgo/capacitor-native-popup';

const canvas = document.querySelector<HTMLCanvasElement>('#popup')!;

const popup = new NativePopupSurface(canvas, {
  style: 'glass-card',
  theme: 'auto',
  title: 'Update ready',
  message: 'Restart to use the new version.',
  actions: [
    { id: 'restart', title: 'Restart now', role: 'default' },
    { id: 'later', title: 'Later', role: 'cancel' },
  ],
  onAction: ({ actionId }) => console.log(actionId),
});

await popup.start();
await popup.update({ title: 'Restarting' });
await popup.setVisible(false);

await popup.stop();
```

## Use a real native view

```typescript
const popup = new NativePopupSurface(container, {
  mode: 'native-view',
  placement: 'same-layer',
  style: 'popover',
  title: 'Saved',
  actions: [{ id: 'ok', title: 'OK', role: 'default' }],
});

await popup.start();
```

Pass a container element instead of a canvas when `mode` is `native-view`.

## Good to know

- Browsers draw a clickable canvas preview that emits the same action events.
- Stop surfaces that are no longer on screen. Each one uses a hardware encoder and decoder.
- Test on real devices, because encoder limits differ between phones.

## Useful links

- [Native Popup docs](/docs/plugins/native-popup/)
- [All Native Surface libraries](/libraries/)
- [Source on GitHub](https://github.com/Cap-go/capacitor-native-popup/)
