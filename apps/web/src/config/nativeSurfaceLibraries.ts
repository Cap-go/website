import { actions } from './plugins'

const cardTags = {
  '@capgo/capacitor-native-surface': 'Core library',
  '@capgo/capacitor-native-shader': 'GPU effects',
  '@capgo/capacitor-native-3d': '3D models',
  '@capgo/capacitor-native-charts': 'Live data',
  '@capgo/capacitor-native-lottie': 'Animation',
  '@capgo/capacitor-native-popup': 'Native UI',
}

const findPlugin = (name: string) => {
  const plugin = actions.find((item) => item.name === name)
  if (!plugin) throw new Error(`${name} is missing from the plugin registry`)
  return plugin
}

export const nativeSurfaceLibraries = Object.entries(cardTags).map(([name, tag]) => {
  const slug = name.replace('@capgo/capacitor-', '')
  return { ...findPlugin(name), name, tag, slug, image: `/libraries/${slug}.webp` }
})

/** Existing plugins with a Native Surface integration pull request. */
export const nativeSurfaceIntegrations = [
  { name: '@capgo/camera-preview', use: 'Camera feed in a canvas', pullRequest: 512 },
  { name: '@capgo/capacitor-barcode-scanner', use: 'Scanner in a canvas', pullRequest: 3 },
  { name: '@capgo/capacitor-ricoh360', use: '360 preview in a canvas', pullRequest: 31 },
  { name: '@capgo/capacitor-native-map', use: 'Canvas and in-page maps', pullRequest: 23 },
  { name: '@capgo/capacitor-video-player', use: 'Canvas and in-page video', pullRequest: 139 },
  { name: '@capgo/capacitor-ivs-player', use: 'In-page live streams', pullRequest: 139 },
  { name: '@capgo/capacitor-youtube-player', use: 'In-page YouTube player', pullRequest: 101 },
  { name: '@capgo/capacitor-twilio-video', use: 'Video call tiles', pullRequest: 24 },
  { name: '@capgo/capacitor-admob', use: 'In-feed ad banners', pullRequest: 85 },
  { name: '@capgo/capacitor-pdf-viewer', use: 'Canvas and in-page PDFs', pullRequest: 19 },
  { name: '@capgo/capacitor-native-loader', use: 'Transparent inline loaders', pullRequest: 24 },
  { name: '@capgo/capacitor-date-picker', use: 'Inline date picker', pullRequest: 30 },
].map((item) => {
  const plugin = findPlugin(item.name)
  return { ...item, plugin, pullRequestHref: `${plugin.href}pull/${item.pullRequest}` }
})

export const isNativeSurfaceLibrary = (name?: string) => nativeSurfaceLibraries.some((library) => library.name === name)
export const getNativeSurfaceIntegration = (name?: string) => nativeSurfaceIntegrations.find((item) => item.name === name)
