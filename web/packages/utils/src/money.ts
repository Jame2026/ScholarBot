/**
 * Money helpers.
 *
 * Money is always exchanged as integer **minor units** (`amount_minor`) plus an
 * ISO-4217 currency (CONVENTIONS.md §4). Nothing in this module divides into a
 * float: the major/minor split is done with `bigint` division and the result is
 * rendered by `Intl.NumberFormat`, so `0.1 + 0.2` style drift cannot happen.
 */

import { toIntlLocale, type AppLocale } from './format'

/** Currencies the product charges in. */
export type MoneyCurrency = 'USD' | 'KHR'

/** Locales money can be rendered in; `km` is the default. */
export type MoneyLocale = AppLocale

/** Number of fractional digits in one major unit, per currency. */
const CURRENCY_MINOR_DIGITS: Record<MoneyCurrency, number> = {
  USD: 2,
  // Riel has no subunits; prices are quoted as whole riel.
  KHR: 0,
}

/** Best-effort currency symbols used by the no-`Intl` fallback path. */
const CURRENCY_SYMBOLS: Record<MoneyCurrency, string> = {
  USD: '$',
  KHR: '\u17DB',
}

const KHMER_DIGITS = '០១២៣៤៥៦៧៨៩'

/**
 * Normalize a minor-unit amount to a bigint without ever building a float
 * fraction. Non-integer numbers are rounded to the nearest minor unit because a
 * non-integer minor amount is already a caller bug.
 */
function toMinorUnits(amountMinor: number | bigint): bigint {
  if (typeof amountMinor === 'bigint') return amountMinor
  if (!Number.isFinite(amountMinor)) {
    throw new RangeError(`formatMoney received a non-finite amount: ${amountMinor}`)
  }
  return BigInt(Math.round(amountMinor))
}

/** Group a digit string in threes, e.g. `1234567` -> `1,234,567`. */
function groupDigits(digits: string): string {
  let grouped = ''
  for (let index = 0; index < digits.length; index += 1) {
    const remaining = digits.length - index
    grouped += digits.charAt(index)
    if (remaining > 1 && (remaining - 1) % 3 === 0) grouped += ','
  }
  return grouped
}

/**
 * Fallback used when `Intl.NumberFormat` is unavailable or throws (for example
 * an old WebView with a stripped ICU). Grouping and symbols are fixed to the
 * two supported locales.
 */
function formatMoneyFallback(
  major: bigint,
  fraction: string,
  currency: MoneyCurrency,
  locale: MoneyLocale,
  isNegative: boolean,
): string {
  const grouped = groupDigits(major.toString())
  const number = fraction.length > 0 ? `${grouped}.${fraction}` : grouped
  const signed = isNegative ? `-${number}` : number
  if (locale === 'en') return `${currency} ${signed}`
  return `${signed}${CURRENCY_SYMBOLS[currency]}`
}

/**
 * Format an integer minor-unit amount as a localized currency string.
 *
 * - `USD` renders exactly two decimals, `KHR` none.
 * - Khmer (`km`, the default) places the symbol after the amount and uses the
 *   Khmer riel sign `៛`; English (`en`) uses the standard `en-US` layout.
 *
 * Rendering only uses integer math: the major part comes from bigint division
 * and the fractional digits are the bigint remainder padded to width, so the
 * formatted value is exact for any amount that fits in a bigint.
 */
export function formatMoney(
  amountMinor: number | bigint,
  currency: MoneyCurrency,
  locale: MoneyLocale = 'km',
): string {
  const minor = toMinorUnits(amountMinor)
  const digits = CURRENCY_MINOR_DIGITS[currency]
  const factor = 10n ** BigInt(digits)
  const isNegative = minor < 0n
  const absolute = isNegative ? -minor : minor
  const major = absolute / factor
  const remainder = absolute % factor
  const fraction = digits === 0 ? '' : remainder.toString().padStart(digits, '0')

  try {
    const formatter = new Intl.NumberFormat(toIntlLocale(locale), {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: true,
    })

    // `-0n` is just `0n`, so a negative amount smaller than one major unit has
    // to borrow the sign from `-1n` and then have its integer digit replaced.
    const signedMajor = isNegative ? (major === 0n ? -1n : -major) : major
    const parts = formatter.formatToParts(signedMajor)
    const output: string[] = []
    let wroteInteger = major !== 0n || !isNegative

    for (const part of parts) {
      if (part.type === 'fraction') {
        output.push(fraction)
        continue
      }
      if (part.type === 'integer' && !wroteInteger) {
        output.push('0')
        wroteInteger = true
        continue
      }
      output.push(part.value)
    }

    return output.join('')
  } catch {
    return formatMoneyFallback(major, fraction, currency, locale, isNegative)
  }
}

/** Replace Khmer digits (`០`-`៩`) with ASCII digits. */
function normalizeDigits(value: string): string {
  let output = ''
  for (const character of value) {
    const index = KHMER_DIGITS.indexOf(character)
    output += index === -1 ? character : String(index)
  }
  return output
}

/**
 * Parse a human-entered amount into integer minor units.
 *
 * Accepts grouping separators (`1,234.50`), currency markers (`$`, `៛`, `USD`,
 * `KHR`), Khmer digits, a leading sign, and up to any number of fractional
 * digits (extra digits are rounded half-up). Returns `null` instead of throwing
 * so a form can show a validation message.
 */
export function parseMoneyInput(value: string, currency: MoneyCurrency): number | null {
  if (typeof value !== 'string') return null

  let cleaned = normalizeDigits(value).trim()
  if (cleaned.length === 0) return null

  cleaned = cleaned
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace(/USD|KHR/gi, '')
    .replace(/[$៛]|ដុល្លារ|រៀល/gu, '')
    .replace(/,/g, '')

  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(cleaned)
  if (!match) return null

  const [, sign = '', integerRaw = '', fractionRaw] = match
  if (integerRaw.length === 0 && (fractionRaw === undefined || fractionRaw.length === 0)) {
    return null
  }

  const digits = CURRENCY_MINOR_DIGITS[currency]
  const factor = 10n ** BigInt(digits)
  const integerPart = integerRaw.length === 0 ? 0n : BigInt(integerRaw)
  let total = integerPart * factor

  if (fractionRaw !== undefined && fractionRaw.length > 0) {
    const kept = digits === 0 ? '' : fractionRaw.slice(0, digits).padEnd(digits, '0')
    let fraction = kept.length === 0 ? 0n : BigInt(kept)
    const nextDigit = fractionRaw.charAt(digits)
    if (nextDigit >= '5') fraction += 1n
    // A carry can push the fraction to the next major unit; adding it to the
    // already-scaled integer keeps the math exact.
    total += fraction
  }

  const signed = sign === '-' ? -total : total
  const max = BigInt(Number.MAX_SAFE_INTEGER)
  if (signed > max || signed < -max) return null

  return Number(signed)
}
