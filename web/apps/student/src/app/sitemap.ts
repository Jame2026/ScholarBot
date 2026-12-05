import type { MetadataRoute } from 'next'

import { locales } from '@scholarbot/i18n'

import { publicEnv } from '@/env'
import { MARKETING_PATHS } from '@/shared/constants/routes'

/**
 * Sitemap for the public site.
 *
 * Only the marketing routes are listed, in both locales, because they are the only
 * crawlable pages: the authenticated app is behind a session and the Mini App renders
 * inside Telegram. Each entry lists its locale alternates so search engines index `/km`
 * and `/en` as translations of one document rather than duplicates.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')

  return MARKETING_PATHS.flatMap((path) =>
    locales.map((locale) => ({
      url: `${base}/${locale}${path}`,
      changeFrequency: 'monthly' as const,
      priority: path === '' ? 1 : 0.7,
      alternates: {
        languages: Object.fromEntries(
          locales.map((alternate) => [alternate, `${base}/${alternate}${path}`]),
        ),
      },
    })),
  )
}
