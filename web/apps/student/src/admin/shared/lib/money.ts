import { parseMoneyInput } from '@scholarbot/utils';

/**
 * Money helpers for admin forms.
 *
 * Money is always `amount_minor BIGINT` + ISO currency (ARCHITECTURE §7); the UI
 * never does float arithmetic on amounts. Staff type major units ("12.50"), which
 * is converted to an integer minor amount before it is sent.
 *
 * *Parsing* delegates to `@scholarbot/utils` — it handles Khmer digits, grouping
 * separators and rounding consistently with the student app.
 *
 * *Display* goes through `shared/lib/format.ts` instead: `formatMoney` renders via
 * `Intl.NumberFormat('km-KH')`, and ICU data differs between Node and the browser
 * (verified against this repo's toolchain: Node renders `125.00$` for USD in
 * `km-KH` where the bundled Chromium renders `$125.00`, and Chromium collapses
 * Khmer month names to English). Server-rendering one and hydrating the other is a
 * hydration mismatch, so formatting is ICU-independent — see the note in
 * `shared/lib/format.ts`.
 */

export const CURRENCIES = ['USD', 'KHR'] as const;

export type Currency = (typeof CURRENCIES)[number];

/**
 * The API types money as `IntegerString = string | number` because a `BIGINT`
 * does not fit a JSON number for every client. Everything that renders or sums
 * money goes through this coercion first.
 */
export type IntegerString = string | number;

/**
 * Coerces an API integer-string amount to a safe JS integer (minor units).
 * Returns `null` for missing/garbage input so a malformed row renders "—"
 * instead of `NaN`.
 */
export function toMinorValue(value: IntegerString | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value.trim());
  if (!Number.isFinite(parsed) || !Number.isSafeInteger(parsed)) {
    return null;
  }
  return parsed;
}

export function isCurrency(value: unknown): value is Currency {
  return value === 'USD' || value === 'KHR';
}

/** Minor-unit exponent: USD cents = 2, KHR has no subunit. */
export function minorUnitExponent(currency: Currency): number {
  return currency === 'USD' ? 2 : 0;
}

/**
 * Parses a staff-entered amount into integer minor units.
 *
 * Rejects zero, negatives and unparseable input: a refund/activation amount must
 * be strictly positive. Returns `null` rather than NaN so callers can surface a
 * localized validation message.
 */
export function parseAmountToMinor(input: string, currency: Currency): number | null {
  const parsed = parseMoneyInput(input, currency);
  if (parsed === null || !Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

/** Formats a minor amount back into an editable major-unit string (`25.00`). */
export function formatMinorAsInput(amountMinor: number, currency: Currency): string {
  const exponent = minorUnitExponent(currency);
  if (exponent === 0) {
    return String(Math.trunc(amountMinor));
  }
  const negative = amountMinor < 0;
  const absolute = Math.abs(Math.trunc(amountMinor));
  const value = (absolute / 10 ** exponent).toFixed(exponent);
  return negative ? `-${value}` : value;
}

/** Remaining refundable amount for an order, floored at zero. */
export function remainingRefundableMinor(amountMinor: number, refundedMinor: number): number {
  return Math.max(0, Math.trunc(amountMinor) - Math.max(0, Math.trunc(refundedMinor)));
}

/** Sums refund amounts without floating point error (all values are integers). */
export function sumMinor(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + Math.trunc(amount), 0);
}
