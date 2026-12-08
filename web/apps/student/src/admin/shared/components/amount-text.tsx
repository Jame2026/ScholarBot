'use client';

import { useLocale } from '@admin/i18n/locale-provider';
import { formatAmountMinor } from '@admin/shared/lib/format';
import { isCurrency, toMinorValue, type Currency, type IntegerString } from '@admin/shared/lib/money';

export interface AmountTextProps {
  /** Integer minor units from the API (`amount_minor`, typed `IntegerString`). */
  amountMinor: IntegerString | null | undefined;
  /** ISO 4217 currency (`USD` | `KHR`). */
  currency: string | null | undefined;
  className?: string;
  /** Replaces a missing/unparseable amount. */
  fallback?: string;
}

/**
 * Renders a money amount from `amount_minor` + `currency`.
 *
 * Formatting goes through `formatAmountMinor`, which is ICU-independent: the value
 * is identical on the server and in the browser, so no hydration mismatch, and
 * Khmer amounts render correctly even where the browser ships trimmed locale
 * data. There is no float path, so `$12.50` can never render as `$12.499999`.
 */
export function AmountText({ amountMinor, currency, className, fallback }: AmountTextProps) {
  const locale = useLocale();
  if (toMinorValue(amountMinor) === null) {
    return <span className={className}>{fallback ?? '—'}</span>;
  }
  const resolved: Currency = isCurrency(currency) ? currency : 'USD';
  return (
    <span className={className} data-currency={resolved}>
      {formatAmountMinor(amountMinor, resolved, locale)}
    </span>
  );
}
