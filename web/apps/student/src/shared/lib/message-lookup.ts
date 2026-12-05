import { defaultLocale, getMessages, type Locale } from '@scholarbot/i18n'

/**
 * Minimal dot-path lookup into the shared catalogs.
 *
 * Used where a React context is unavailable by construction — the root
 * `app/error.tsx` boundary sits above `NextIntlClientProvider`, so it cannot use
 * `useTranslations`. Copy still comes from `@scholarbot/i18n`; only the locale
 * is fixed (the shell locale, since the failing subtree's locale is unknown).
 */
export function lookupMessage(key: string, locale: Locale = defaultLocale): string {
  const catalogs = getMessages(locale) as unknown as Record<string, unknown>
  const segments = key.split('.')

  let current: unknown = catalogs

  for (const segment of segments) {
    if (typeof current !== 'object' || current === null) {
      return key
    }

    current = (current as Record<string, unknown>)[segment]
  }

  return typeof current === 'string' ? current : key
}
