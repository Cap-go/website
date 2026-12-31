import { appDescription } from '@/constants/index'
import { createLdJsonGraph, createServiceLdJson } from '@/lib/ldJson'
import dayjs from 'dayjs'
import { getApiUrl, getUrl } from './urls'

export { baseDomain } from './urls'

const brand = 'Capgo'
const blogTitle = `${brand} | Capacitor Blog`
const blogDescription = 'The best articles to enhance your Capacitor app. Do more with Capacitor and Capgo. Learn how to build a modern app with Capacitor.'

export function formatTime(s: string) {
  // use dayjs to parse dd-mm-yyyy
  const d = dayjs(s, 'YYYY-MM-DD')
  return d.format('MMMM DD, YYYY')
}

export interface RuntimeConfig {
  public: {
    brand: string
    blog_title: string
    blog_description: string
    blog_keywords: string
    baseUrl: string
    baseApiUrl: string
  }
}

export function useRuntimeConfig(): RuntimeConfig {
  return {
    public: {
      brand,
      blog_title: blogTitle,
      blog_description: blogDescription,
      blog_keywords: 'Learning Capacitor, Capacitor updates, OTA updates, mobile app development, update strategy, developer tools',
      baseUrl: getUrl(import.meta.env.BRANCH),
      baseApiUrl: getApiUrl(import.meta.env.BRANCH),
    },
  }
}

// Create the main service ldJSON for Capgo
const capgoService = createServiceLdJson(
  {
    brand: 'Capgo',
    blog_title: blogTitle,
    blog_description: blogDescription,
    blog_keywords: 'Capacitor, Live Updates, Mobile App Development, OTA Updates',
    baseUrl: getUrl(import.meta.env.BRANCH),
    baseApiUrl: getApiUrl(import.meta.env.BRANCH),
  },
  {
    name: 'Capgo - Live Updates for Capacitor',
    description: appDescription,
    url: getUrl(import.meta.env.BRANCH),
    serviceType: 'Software Development Service',
    areaServed: ['Worldwide'],
  },
)

// Default fallback ldJSON graph when a page does not supply its own structured data.
// Intentionally omits BreadcrumbList so pages never inherit unrelated breadcrumbs.
export const structuredData = createLdJsonGraph(
  {
    brand: 'Capgo',
    blog_title: blogTitle,
    blog_description: blogDescription,
    blog_keywords: 'Capacitor, Live Updates, Mobile App Development, OTA Updates',
    baseUrl: getUrl(import.meta.env.BRANCH),
    baseApiUrl: getApiUrl(import.meta.env.BRANCH),
  },
  capgoService,
  {
    includeOrganization: true,
    includeBreadcrumbs: false,
  },
)
