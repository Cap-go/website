import { actions } from './plugins'

const cardTags = {
  '@capgo/capacitor-native-surface': 'Core library',
  '@capgo/capacitor-native-shader': 'GPU effects',
  '@capgo/capacitor-native-3d': '3D models',
  '@capgo/capacitor-native-charts': 'Live data',
  '@capgo/capacitor-native-lottie': 'Animation',
  '@capgo/capacitor-native-popup': 'Native UI',
}

/** The pitch shown first on each library's plugin page. */
const pitches: Record<string, { pitch: string; points: string[] }> = {
  '@capgo/capacitor-native-surface': {
    pitch:
      'Your native code renders on the GPU and the frames appear inside a normal HTML canvas. No more choosing between smooth native graphics and a layout you control with HTML and CSS.',
    points: [
      'Metal, camera, maps, video, 3D, and native views at up to 120 FPS',
      'Rounded corners, z-index, scrolling, and HTML on top just work',
      'One producer in Swift or Kotlin gives any plugin a canvas element',
    ],
  },
  '@capgo/capacitor-native-shader': {
    pitch: 'Liquid glass, metallic orbs, and your own shaders, rendered with Metal and AGSL instead of a struggling WebView, and placed in your page like any element.',
    points: [
      'Five ready-made effects with live tint, speed, and intensity',
      'Compile your own Metal, AGSL, or GLSL shader at runtime',
      'Transparent, so the effect floats over your own HTML',
    ],
  },
  '@capgo/capacitor-native-3d': {
    pitch: 'Show real 3D models in your web UI without a heavy WebGL engine. The phone renders them natively and they scroll and layer like any other element.',
    points: ['Load .usdz, .scn, and .obj models, or use the built-in ones', 'Orbit and zoom with drag and pinch', 'Change metalness, roughness, and color live'],
  },
  '@capgo/capacitor-native-charts': {
    pitch: 'Charts with 10,000+ points that stay smooth on a phone. Drawn natively, streamed into a canvas, styled with CSS.',
    points: ['Line, area, candlestick, bar, and sparkline', 'Append live ticks without resending the series', 'Crosshair scrubbing, pinch to zoom, and panning'],
  },
  '@capgo/capacitor-native-lottie': {
    pitch: 'Lottie, confetti, and vector animations that run off the WebView main thread, so your page stays smooth while they play.',
    points: ['Five presets, from confetti bursts to loaders', 'Play your own Lottie JSON shape animations', 'Tap to burst, drag to scrub the timeline'],
  },
  '@capgo/capacitor-native-popup': {
    pitch: 'Real UIKit and Android popups, glass cards, and action sheets, placed by your HTML layout instead of imitated in CSS.',
    points: ['Glass card, popover, action sheet, context menu, and alert', 'Taps land on the real native buttons', 'Update title, actions, and theme live'],
  },
}

const findPlugin = (name: string) => {
  const plugin = actions.find((item) => item.name === name)
  if (!plugin) throw new Error(`${name} is missing from the plugin registry`)
  return plugin
}

export const nativeSurfaceLibraries = Object.entries(cardTags).map(([name, tag]) => {
  const slug = name.replace('@capgo/capacitor-', '')
  return { ...findPlugin(name), name, tag, slug, image: `/libraries/${slug}.webp`, ...pitches[name] }
})

/** Existing plugins that render inside the page through Native Surface. Apps turn it on with `plugins.<configKey>.nativeSurface: true` in capacitor.config.ts. */
export const nativeSurfaceIntegrations = [
  { name: '@capgo/camera-preview', configKey: 'CameraPreview', use: 'Camera feed in a canvas', pullRequest: 512 },
  { name: '@capgo/capacitor-barcode-scanner', configKey: 'BarcodeScanner', use: 'Scanner in a canvas', pullRequest: 3 },
  { name: '@capgo/capacitor-ricoh360', configKey: 'Ricoh360Camera', use: '360 preview in a canvas', pullRequest: 31 },
  { name: '@capgo/capacitor-native-map', configKey: 'NativeMap', use: 'Canvas and in-page maps', pullRequest: 23 },
  { name: '@capgo/capacitor-video-player', configKey: 'VideoPlayer', use: 'Canvas and in-page video', pullRequest: 139 },
  { name: '@capgo/capacitor-ivs-player', configKey: 'CapacitorIvsPlayer', use: 'In-page live streams', pullRequest: 139 },
  { name: '@capgo/capacitor-youtube-player', configKey: 'YoutubePlayer', use: 'In-page YouTube player', pullRequest: 101 },
  { name: '@capgo/capacitor-twilio-video', configKey: 'CapacitorTwilioVideo', use: 'Video call tiles', pullRequest: 24 },
  { name: '@capgo/capacitor-admob', configKey: 'AdMobPlus', use: 'In-feed ad banners', pullRequest: 85 },
  { name: '@capgo/capacitor-pdf-viewer', configKey: 'PdfViewer', use: 'Canvas and in-page PDFs', pullRequest: 19 },
  { name: '@capgo/capacitor-native-loader', configKey: 'NativeLoader', use: 'Transparent inline loaders', pullRequest: 24 },
  { name: '@capgo/capacitor-date-picker', configKey: 'DatePicker', use: 'Inline date picker', pullRequest: 30 },
].map((item) => {
  const plugin = findPlugin(item.name)
  return { ...item, plugin, pullRequestHref: `${plugin.href}pull/${item.pullRequest}` }
})

export const isNativeSurfaceLibrary = (name?: string) => nativeSurfaceLibraries.some((library) => library.name === name)
export const getNativeSurfaceLibrary = (name?: string) => nativeSurfaceLibraries.find((library) => library.name === name)
export const getNativeSurfaceIntegration = (name?: string) => nativeSurfaceIntegrations.find((item) => item.name === name)
