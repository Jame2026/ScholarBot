'use client';

import { formatMoney } from '@scholarbot/utils';

import { useLocale } from '@/components/LocaleProvider';
import { isCurrency, toMinorValue, type Currency, type IntegerString } from '@/lib/money';

export interface AmountTextProps {
  /** Integer minor units from the API (`amount_minor`, `IntegerString`). */
  amountMinor: IntegerString | null | undefined;
  /** ISO 4217 currency (`USD` | `KHR`). */
  currency: string | null | undefined;
  className?: string;
  /** Replaces a missing/unparseable amount. */
  fallback?: string;
}

/**
 * Money is rendered exclusively through `formatMoney`, from
 * `amount_minor` + `currency`. There is no float path, so a `$12.50` charge can
 * never render as `$12.499999`.
 */
export function AmountText({ amountMinor, currency, className, fallback }: AmountTextProps) {
  const locale = useLocale();
  const minor = toMinorValue(amountMinor);
  if (minor === null) {
    return <span className={className}>{fallback ?? '—'}</span>;
  }
  const resolved: Currency = isCurrency(currency) ? currency : 'USD';
  return (
    <span className={className} data-currency={resolved}>
      {formatMoney(minor, resolved, locale)}
    </span>
  );
}
