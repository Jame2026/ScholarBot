/**
 * Supported locales.
 *
 * `km` is the default (FRONTEND_ARCHITECTURE.md §7); `en` is secondary.
 */

/** Every locale the product ships. Order matters for the language picker. */
export const locales = ['km', 'en'] as const

/** A supported locale tag. */
export type Locale = (typeof locales)[number]

/** The locale used when none is specified and for the `/km` route prefix. */
export const defaultLocale: Locale = 'km'

/** Human-readable endonyms, shown in the language picker. */
export const localeNames: Record<Locale, string> = {
  km: 'ខ្មែរ',
  en: 'English',
}

/** Type guard for untrusted locale input (URL segments, cookies, headers). */
export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value)
}

/**
 * Pick the best supported locale from an `Accept-Language` header or any list
 * of candidate tags, falling back to {@link defaultLocale}.
 */
export function resolveLocale(candidates: readonly string[]): Locale {
  for (const candidate of candidates) {
    const normalized = candidate.toLowerCase()
    if (normalized.startsWith('km') || normalized === 'kh') return 'km'
    if (normalized.startsWith('en')) return 'en'
  }
  return defaultLocale
}
