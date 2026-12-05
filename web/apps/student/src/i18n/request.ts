import { getMessages, type Locale } from '@scholarbot/i18n'
import type { AbstractIntlMessages } from 'next-intl'
import { getRequestConfig } from 'next-intl/server'

import { resolveLocale } from '@/shared/lib/locale'

/**
 * next-intl request configuration (wired by `next.config.ts`).
 *
 * The locale the proxy negotiated arrives through `requestLocale`; anything
 * unexpected falls back to Khmer rather than throwing, so a mangled URL still
 * renders the marketing site. `setRequestLocale` in the route layouts also
 * primes this value, which keeps static rendering possible.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale: Locale = resolveLocale(requested)

  return {
    locale,
    messages: getMessages(locale) as unknown as AbstractIntlMessages,
    // All timestamps are presented in Cambodian time (ARCHITECTURE.md §6).
    timeZone: 'Asia/Phnom_Penh',
    formats: {
      dateTime: {
        short: { day: 'numeric', month: 'short', year: 'numeric' },
      },
    },
  }
})
