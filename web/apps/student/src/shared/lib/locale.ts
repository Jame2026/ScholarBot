import { z } from 'zod'

import { defaultLocale, isLocale, locales, type Locale } from '@scholarbot/i18n'

/** Shared, client-safe locale helpers. */

/** Zod schema for a locale coming from a form or Server Action argument. */
export const localeSchema = z.custom<Locale>((value) => typeof value === 'string' && isLocale(value), {
  message: 'Unsupported locale',
})

/** Locales in display order (Khmer first, because it is the product default). */
export const supportedLocales: readonly Locale[] = locales

/** Narrows an arbitrary route/build value to a supported locale. */
export function resolveLocale(raw: string | undefined): Locale {
  return isLocale(raw) ? raw : defaultLocale
}

/** True when the route parameter is a locale we actually serve. */
export function isValidLocale(raw: string | undefined): boolean {
  return isLocale(raw)
}

/**
 * Builds a locale-prefixed path. All student routes live under `/[locale]`,
 * so links must be built with this helper instead of hard-coded prefixes.
 */
export function localePath(locale: Locale, path = ''): string {
  const normalized = path === '/' || path.length === 0 ? '' : path.startsWith('/') ? path : `/${path}`
  return `/${locale}${normalized}`
}

/** The other locale, used by the language switcher. */
export function otherLocale(locale: Locale): Locale {
  return locale === 'km' ? 'en' : 'km'
}
