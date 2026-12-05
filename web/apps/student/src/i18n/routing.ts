import { defaultLocale, locales } from '@scholarbot/i18n'
import { defineRouting } from 'next-intl/routing'

/**
 * next-intl routing configuration.
 *
 * `km` is the product default and every route is explicitly prefixed
 * (`/km/...`, `/en/...`) so links are unambiguous and the Mini App deep links
 * keep working across locale switches.
 */
export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
  localeDetection: true,
})

export type AppLocale = (typeof routing.locales)[number]
