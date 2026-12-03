/**
 * Locale-aware formatting helpers.
 *
 * All dates are displayed in `Asia/Phnom_Penh` (CONVENTIONS.md §6: periods are
 * stored in UTC and converted only at the presentation layer). Khmer is the
 * default locale, so every helper falls back to `km`.
 */

/** Application locales supported by ScholarBot. */
export type AppLocale = 'km' | 'en'

/** A value accepted by the date formatters. Strings are parsed by `Date`. */
export type DateInput = Date | string | number

/** The IANA zone every user-facing date is rendered in. */
export const DISPLAY_TIME_ZONE = 'Asia/Phnom_Penh'

const INTL_LOCALES: Record<AppLocale, string> = {
  km: 'km-KH',
  en: 'en-US',
}

/**
 * Map an app locale to the BCP-47 tag passed to `Intl`.
 *
 * `km-KH` gives Khmer month names while keeping Western digits, which matches
 * how the product numbers lessons and prices.
 */
export function toIntlLocale(locale: AppLocale = 'km'): string {
  return INTL_LOCALES[locale]
}

/** True for a `Date` that is not `Invalid Date`. */
function isValidDate(date: Date): boolean {
  return !Number.isNaN(date.getTime())
}

function toDate(input: DateInput): Date | null {
  const date = input instanceof Date ? input : new Date(input)
  return isValidDate(date) ? date : null
}

/**
 * Format an integer or bigint with locale grouping.
 *
 * Non-finite numbers return an empty string instead of `"NaN"` so callers can
 * render the result unconditionally.
 */
export function formatNumber(value: number | bigint, locale: AppLocale = 'km'): string {
  if (typeof value === 'number' && !Number.isFinite(value)) return ''
  try {
    return new Intl.NumberFormat(toIntlLocale(locale)).format(value)
  } catch {
    return String(value)
  }
}

/**
 * Format a date as `15 មករា 2025` (km) or `Jan 15, 2025` (en).
 *
 * Invalid input returns an empty string; never throw from a render path.
 */
export function formatDate(input: DateInput, locale: AppLocale = 'km'): string {
  const date = toDate(input)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(toIntlLocale(locale), {
      dateStyle: 'medium',
      timeZone: DISPLAY_TIME_ZONE,
    }).format(date)
  } catch {
    return ''
  }
}

/**
 * Format a date and time as `15 មករា 2025, 5:30 PM` (km) or
 * `Jan 15, 2025, 5:30 PM` (en), always in `Asia/Phnom_Penh`.
 */
export function formatDateTime(input: DateInput, locale: AppLocale = 'km'): string {
  const date = toDate(input)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(toIntlLocale(locale), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: DISPLAY_TIME_ZONE,
    }).format(date)
  } catch {
    return ''
  }
}
