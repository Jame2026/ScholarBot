import 'server-only'

import type { AbstractIntlMessages } from 'next-intl'
import { getMessages, type Locale } from '@scholarbot/i18n'
import { setRequestLocale } from 'next-intl/server'

import { resolveLocale } from '@/shared/lib/locale'

/**
 * Server-side i18n helpers.
 *
 * Next.js 16 requires the `<html>` shell in the root layout, so the locale lives
 * in the `[locale]` segment rather than in `next/root-params`. Calling
 * `setRequestLocale` primes next-intl's request cache, which keeps the marketing
 * routes statically renderable.
 */

/** Registers the route locale for this render pass and returns it. */
export function enableLocale(raw: string | undefined): Locale {
  const locale = resolveLocale(raw)
  setRequestLocale(locale)
  return locale
}

/**
 * Messages for the current locale, ready for `NextIntlClientProvider`.
 *
 * The catalogs are authored as nested JSON; next-intl consumes exactly that
 * shape, so the cast only narrows the catalog's inferred literal type.
 */
export function messagesFor(locale: Locale): AbstractIntlMessages {
  return getMessages(locale) as unknown as AbstractIntlMessages
}
