import { formatMoney } from '@scholarbot/utils';

import type { AdminLocale } from '@/lib/messages';

/**
 * Money helpers for admin forms.
 *
 * The API stores money as `amount_minor BIGINT` + ISO currency (ARCHITECTURE
 * §7): the UI must never do float arithmetic on amounts. Staff type major units
 * ("12.50"), which is converted to an integer minor amount before it is sent;
 * formatting goes through the shared `formatMoney` helper.
 */

export const CURRENCIES = ['USD', 'KHR'] as const;

export type Currency = (typeof CURRENCIES)[number];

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
 * Accepts `12`, `12.5`, `12.50`, `1,250.00`; rejects zero, negatives, too many
 * decimals for the currency, and non-numeric input. Returns `null` rather than
 * NaN so callers can surface a validation message.
 */
export function parseAmountToMinor(input: string, currency: Currency): number | null {
  const normalized = input.replace(/[\s,_]/g, '').trim();
  if (normalized.length === 0) {
    return null;
  }
  const exponent = minorUnitExponent(currency);
  const pattern = exponent === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${exponent}})?$`);
  if (!pattern.test(normalized)) {
    return null;
  }
  const [wholePart, fractionPart = ''] = normalized.split('.');
  if (wholePart === undefined || wholePart.length === 0) {
    return null;
  }
  const paddedFraction = fractionPart.padEnd(exponent, '0');
  const minor = Number(`${wholePart}${paddedFraction}`);
  if (!Number.isSafeInteger(minor) || minor <= 0) {
    return null;
  }
  return minor;
}

/** Formats a minor amount back into an editable major-unit string. */
export function formatMinorAsInput(amountMinor: number, currency: Currency): string {
  const exponent = minorUnitExponent(currency);
  if (exponent === 0) {
    return String(Math.trunc(amountMinor));
  }
  const negative = amountMinor < 0;
  const absolute = Math.abs(Math.trunc(amountMinor));
  const divisor = 10 ** exponent;
  const value = (absolute / divisor).toFixed(exponent);
  return negative ? `-${value}` : value;
}

/** Display helper; `formatMoney` owns locale formatting and symbol placement. */
export function formatAmount(
  amountMinor: number,
  currency: Currency,
  locale: AdminLocale = 'km',
): string {
  return formatMoney(amountMinor, currency, locale);
}

/** Remaining refundable amount for an order, floored at zero. */
export function remainingRefundableMinor(amountMinor: number, refundedMinor: number): number {
  return Math.max(0, Math.trunc(amountMinor) - Math.max(0, Math.trunc(refundedMinor)));
}
