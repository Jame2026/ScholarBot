import type { MetadataRoute } from 'next'

import { publicEnv } from '@/env'

/**
 * Crawler policy.
 *
 * The authenticated app, the Mini App and the API are disallowed: they are private,
 * session-bound, or machine endpoints, and an indexed `/km/lessons` would only ever
 * return a redirect for a crawler. `sitemap` is advertised so the public pages are
 * discovered without a crawl of the whole origin.
 */
export default function robots(): MetadataRoute.Robots {
  const base = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/*/lessons', '/*/tutor', '/*/subscription', '/*/checkout', '/*/profile', '/*/tg/'],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  }
}
