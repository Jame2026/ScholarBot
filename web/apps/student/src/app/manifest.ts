import type { MetadataRoute } from 'next'

import { defaultLocale, getMessages } from '@scholarbot/i18n'

/**
 * Web app manifest.
 *
 * Name and description come from the Khmer catalog, because that is the product default
 * and the PWA is installed by students, not by English-first reviewers. `start_url`
 * points at the Mini App entry so an installed shortcut opens the surface whose chrome
 * fits Telegram and the browser equally.
 */
export default function manifest(): MetadataRoute.Manifest {
  const t = getMessages(defaultLocale)

  return {
    name: t.common.appName,
    short_name: t.common.appName,
    description: t.common.tagline,
    lang: defaultLocale,
    dir: 'ltr',
    start_url: `/${defaultLocale}/tg/start`,
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#0b1220',
    categories: ['education'],
    // No maskable icon is listed: a mis-cropped Khmer glyph is worse than a plain one.
    icons: [{ src: '/favicon.ico', sizes: 'any', type: 'image/x-icon' }],
  }
}
