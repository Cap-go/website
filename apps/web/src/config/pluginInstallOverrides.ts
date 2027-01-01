import { tailwindCapacitorCoreVueItems, tailwindCapacitorVueRegistryUrl } from '../../../shared/config/tailwindCapacitorRegistry'

export type PluginInstallOverride = {
  commands: string[]
  managers?: { label: string; command: string }[]
  installFaqAnswer: string
  openSourceFaqAnswer?: string
  installNote?: string
  skipNativePluginFaqs?: boolean
  frameworkFaqAnswer?: string
  hideNpm?: boolean
}

/** Native Surface libraries bring Native Surface with them: apps install only the library. */
const nativeSurfaceLibrary = (name: string): PluginInstallOverride => ({
  commands: [`bun add ${name}`, 'bunx cap sync'],
  managers: [
    { label: 'npm', command: `npm install ${name}` },
    { label: 'pnpm', command: `pnpm add ${name}` },
    { label: 'yarn', command: `yarn add ${name}` },
  ],
  installNote: 'Native Surface comes with it. bunx cap sync adds its native code on iOS and Android.',
  installFaqAnswer: `Run "bun add ${name}" (or "npm install ${name}"), then run "bunx cap sync". Native Surface comes with the library and cap sync adds its native code on iOS and Android, so there is nothing else to install. Import the library from "${name}" in your app code.`,
})

export const pluginInstallOverrides: Record<string, PluginInstallOverride> = {
  '@capgo/capacitor-native-surface': {
    commands: [],
    managers: [],
    installFaqAnswer:
      'You do not install Native Surface in your app. Each Native Surface library (Native Shader, Native 3D, Native Popup, Native Charts, Native Lottie) brings it: run "bun add" for the library, then "bunx cap sync". Plugins such as Camera Preview or Native Map turn it on with their own nativeSurface option in capacitor.config.ts, for example plugins.CameraPreview.nativeSurface set to true, followed by "bunx cap sync".',
  },
  '@capgo/capacitor-native-shader': nativeSurfaceLibrary('@capgo/capacitor-native-shader'),
  '@capgo/capacitor-native-3d': nativeSurfaceLibrary('@capgo/capacitor-native-3d'),
  '@capgo/capacitor-native-popup': nativeSurfaceLibrary('@capgo/capacitor-native-popup'),
  '@capgo/capacitor-native-charts': nativeSurfaceLibrary('@capgo/capacitor-native-charts'),
  '@capgo/capacitor-native-lottie': nativeSurfaceLibrary('@capgo/capacitor-native-lottie'),
  '@capgo/tailwind-capacitor': {
    commands: tailwindCapacitorCoreVueItems.map((item) => `npx shadcn-vue@latest add ${tailwindCapacitorVueRegistryUrl(item)}`),
    managers: [],
    skipNativePluginFaqs: true,
    hideNpm: true,
    installFaqAnswer:
      'This is a shadcn registry, not a native Capacitor plugin. Do not run bun add or bunx cap sync. In a Vue 3 app with Tailwind CSS v4 and a project-level components.json, run npx shadcn-vue@latest add with the raw GitHub registry URLs for capacitor-tailwind, capacitor-provider, capacitor-shared, and capacitor-icons, then add components the same way. The Install section on this page has framework tabs for Vue, React, and Angular.',
    frameworkFaqAnswer:
      'The v4 registry ships Vue, React, and Angular components from public/r/, public/r/react/, and public/r/angular/. The Capgo plugin page and docs list pinned install commands for each framework.',
    openSourceFaqAnswer:
      'Yes. The source is public on GitHub at https://github.com/Cap-go/tailwind-capacitor/. Vue components install with npx shadcn-vue add; React with npx shadcn add; Angular with registry-add from the tailwind-capacitor package. This version is not published to npm. Bug reports and pull requests are welcome.',
  },
}
