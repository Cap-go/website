import { translationReadinessManifestKey, type TranslationStoreReader } from '../translationReadiness'

export function manifestReadinessStore(origin: string, manifestByPath: Record<string, string[]>): TranslationStoreReader {
  return {
    async get(key: string) {
      for (const [pathname, locales] of Object.entries(manifestByPath)) {
        const url = new URL(pathname, origin)
        const manifestKey = await translationReadinessManifestKey(url)
        if (manifestKey === key) {
          return {
            text: async () => JSON.stringify({ locales, updatedAt: Date.now() }),
          }
        }
      }
      return null
    },
  }
}