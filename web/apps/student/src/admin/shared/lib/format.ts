import type { AdminLocale } from '@admin/i18n/messages';
import { minorUnitExponent, toMinorValue, type Currency, type IntegerString } from '@admin/shared/lib/money';

/**
 * Hydration-safe, ICU-independent formatting for money and timestamps.
 *
 * Why this module exists (and why it does not simply call `formatMoney`/
 * `formatDateTime` from `@scholarbot/utils`):
 *
 * Those helpers use `Intl` with a locale tag (`km-KH`). The *ICU data* behind
 * `Intl` differs between the Node.js server and the browser. Verified in this
 * repo's own toolchain: Node 24 (ICU 78) renders `125 USD` in `km-KH` as
 * `125.00$`, while the bundled Chromium renders `$125.00` and collapses `KHR` to
 * `KHR 125` — and Khmer dates fall back to English month names. Rendering those
 * on the server and again in the browser produces a React hydration mismatch:
 * React regenerates the tree on the client, which is both a correctness bug and
 * a real accessibility/UX problem (the page re-renders under the user).
 *
 * It is also the right call for the product: `km` is the default locale and
 * low-end Android WebViews frequently ship trimmed ICU data, so "let the browser
 * decide" means Khmer dates silently render in English on exactly the devices we
 * care about.
 *
 * So: Khmer/English rendering is done here with fixed rules and integer math.
 * `Intl` is not consulted for anything user-visible, which makes server and
 * client output identical by construction. Report: `@scholarbot/utils`'s
 * `formatMoney`/`formatDate` should gain a timezone/locale-stable mode; until
 * then this app formats through this module.
 */

const KHMER_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
] as const;

const ENGLISH_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Khmer riel sign and US dollar symbol, as the product uses them. */
const CURRENCY_SYMBOL: Record<Currency, string> = {
  USD: '$',
  KHR: '៛',
};

/**
 * Asia/Phnom_Penh is UTC+07:00 permanently: Cambodia has had no daylight saving
 * since 1975, so a fixed offset is exact and needs no IANA database in the
 * browser. Displaying in this zone is required by CONVENTIONS.md §6.
 */
const PHNOM_PENH_OFFSET_MINUTES = 7 * 60;

/** Groups an ASCII digit string in threes (`1234567` -> `1,234,567`). */
function groupDigits(digits: string): string {
  let grouped = '';
  for (let index = 0; index < digits.length; index += 1) {
    const remaining = digits.length - index;
    grouped += digits.charAt(index);
    if (remaining > 1 && (remaining - 1) % 3 === 0) {
      grouped += ',';
    }
  }
  return grouped;
}

/** Locale-independent integer formatting; never uses `Intl`. */
export function formatInteger(value: number, _locale: AdminLocale = 'km'): string {
  if (!Number.isFinite(value)) {
    return '';
  }
  const rounded = Math.trunc(value);
  const negative = rounded < 0;
  const grouped = groupDigits(Math.abs(rounded).toString());
  return negative ? `-${grouped}` : grouped;
}

/**
 * Formats `amount_minor` + `currency` for display, identically on server and
 * client.
 *
 * - USD renders two decimals, KHR none (Riel has no subunit).
 * - `km` puts the symbol after the amount (`125.00$`, `1,250៛`).
 * - `en` puts the symbol before (`$125.00`, `៛1,250`).
 */
export function formatAmountMinor(
  amountMinor: IntegerString | null | undefined,
  currency: Currency,
  locale: AdminLocale = 'km',
): string {
  const minor = toMinorValue(amountMinor);
  if (minor === null) {
    return '—';
  }
  const exponent = minorUnitExponent(currency);
  const factor = 10 ** exponent;
  const negative = minor < 0;
  const absolute = Math.abs(minor);
  const major = Math.trunc(absolute / factor);
  const fraction = exponent === 0 ? '' : String(absolute % factor).padStart(exponent, '0');

  const number = exponent === 0 ? groupDigits(String(major)) : `${groupDigits(String(major))}.${fraction}`;
  const signed = negative ? `-${number}` : number;
  const symbol = CURRENCY_SYMBOL[currency];
  return locale === 'km' ? `${signed}${symbol}` : `${symbol}${signed}`;
}

/** Parses an ISO/serialised timestamp; returns `null` for invalid input. */
export function parseTimestamp(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface PhnomPenhParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** Shifts a timestamp into UTC+07:00 and reads its calendar fields. */
function phnomPenhParts(date: Date): PhnomPenhParts {
  const shifted = new Date(date.getTime() + PHNOM_PENH_OFFSET_MINUTES * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

function hour12(hour: number): { hour: number; period: 'AM' | 'PM' } {
  const period = hour < 12 ? 'AM' : 'PM';
  const normalized = hour % 12 === 0 ? 12 : hour % 12;
  return { hour: normalized, period };
}

/** `10 មករា 2025` (km) / `Jan 10, 2025` (en), always in Asia/Phnom_Penh. */
export function formatCalendarDate(
  value: string | number | Date | null | undefined,
  locale: AdminLocale = 'km',
): string {
  const date = parseTimestamp(value);
  if (!date) {
    return '';
  }
  const { year, month, day } = phnomPenhParts(date);
  if (locale === 'km') {
    return `${day} ${KHMER_MONTHS[month] ?? ''} ${year}`;
  }
  return `${ENGLISH_MONTHS[month] ?? ''} ${day}, ${year}`;
}

/** Date + time, e.g. `10 មករា 2025, 10:04 AM`, always in Asia/Phnom_Penh. */
export function formatCalendarDateTime(
  value: string | number | Date | null | undefined,
  locale: AdminLocale = 'km',
): string {
  const date = parseTimestamp(value);
  if (!date) {
    return '';
  }
  const { hour, minute } = phnomPenhParts(date);
  const time = hour12(hour);
  const clock = `${time.hour}:${String(minute).padStart(2, '0')} ${time.period}`;
  return `${formatCalendarDate(date, locale)}, ${clock}`;
}

/** ISO-ish label for tooltips (`2025-01-10T03:04:05.000Z`) without ICU. */
export function formatIsoUtc(value: string | number | Date | null | undefined): string {
  const date = parseTimestamp(value);
  return date ? date.toISOString() : '';
}
