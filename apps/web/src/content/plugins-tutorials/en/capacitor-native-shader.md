---
title: Using @capgo/capacitor-native-shader
description: Run liquid glass, metal, aurora, and custom GPU shaders in an HTML canvas with transparency and touch.
---

# Using @capgo/capacitor-native-shader

Native Shader brings Metal and Android GPU effects to a normal page element. Pick a preset, tint it, or compile your own shader at runtime.

## Install

```bash
npm install @capgo/capacitor-native-shader @capgo/capacitor-native-surface
npx cap sync
```

Version 9 needs Capacitor 9, iOS 16.4 or later, and Android 8 or later.

## Add it to a page

```typescript
import { defineNativeShaderElement } from '@capgo/capacitor-native-shader';

defineNativeShaderElement();
```

```html
<native-shader-canvas
  preset="liquid-glass"
  tint-hex="#38bdf8"
  alpha
  style="height: 320px; border-radius: 24px"
></native-shader-canvas>
```

## Control it from TypeScript

```typescript
import { NativeShaderSurface } from '@capgo/capacitor-native-shader';

const canvas = document.querySelector<HTMLCanvasElement>('#shader')!;

const surface = new NativeShaderSurface(canvas, {
  preset: 'metallic-orb',
  alpha: true,
  speed: 1,
  intensity: 1.2,
});

await surface.start();
await surface.setPreset('aurora-fluid');
await surface.setUniforms({ speed: 1.5, tintHex: '#c084fc' });

await surface.stop();
```

## Compile a custom shader

```typescript
import { Capacitor } from '@capacitor/core';
import { NativeShader } from '@capgo/capacitor-native-shader';

// Android compiles AGSL. The browser preview compiles GLSL ES 3.00.
const agsl = `
  half4 main(float2 fragCoord) {
    float height = u_stackedAlpha > 0.5 ? u_resolution.y * 0.5 : u_resolution.y;
    bool isAlphaHalf = u_stackedAlpha > 0.5 && fragCoord.y >= height;
    float2 uv = float2(fragCoord.x / u_resolution.x, (isAlphaHalf ? fragCoord.y - height : fragCoord.y) / height);
    float wave = 0.5 + 0.5 * sin(uv.x * 10.0 + u_time * u_speed * 3.0);
    float3 rgb = mix(float3(0.1, 0.7, 1.0), float3(1.0, 0.3, 0.8), wave);
    return finalizeOutput(rgb, 0.85, uv, u_resolution.x / height, isAlphaHalf);
  }
`;

const glsl = `
  void main() {
    float wave = 0.5 + 0.5 * sin(v_uv.x * 10.0 + u_time * u_speed * 3.0);
    vec3 rgb = mix(vec3(0.1, 0.7, 1.0), vec3(1.0, 0.3, 0.8), wave);
    fragColor = vec4(rgb * 0.85, 0.85);
  }
`;

const { compiled } = await NativeShader.compileShader({
  id: 'neon-wave',
  metalSource: `
    fragment float4 fs_custom(VSOut in [[stage_in]], constant ShaderUniforms &u [[buffer(0)]]) {
      bool isAlphaHalf = false;
      float2 uv = resolveStackedUV(in.uv, u, isAlphaHalf);
      float wave = 0.5 + 0.5 * sin(uv.x * 10.0 + u.time * u.speed * 3.0);
      float3 rgb = mix(float3(0.1, 0.7, 1.0), float3(1.0, 0.3, 0.8), wave);
      return finalizeOutput(rgb, 0.85, uv, isAlphaHalf, u);
    }
  `,
  glslSource: Capacitor.getPlatform() === 'android' ? agsl : glsl,
});

if (compiled) await surface.setPreset('neon-wave');
```

Check `compiled` before you switch. Custom shaders need Android 13 or later. On Android 8 to 12, `compiled` is `true` but the shader does not run.

## Good to know

- Android 13 and later use AGSL shaders. Android 8 to 12 use hardware canvas gradients for the presets.
- Stop surfaces that are no longer on screen. Each one uses a hardware encoder and decoder.
- Test on real devices, because encoder limits differ between phones.

## Useful links

- [Native Shader docs](/docs/plugins/native-shader/)
- [All Native Surface libraries](/libraries/)
- [Source on GitHub](https://github.com/Cap-go/capacitor-native-shader/)
