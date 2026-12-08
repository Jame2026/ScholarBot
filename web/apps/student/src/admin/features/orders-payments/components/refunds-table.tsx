import type { Refund } from '@scholarbot/api-client';

import type { AdminLocale, Translate } from '@admin/i18n/messages';
import type { Currency } from '@admin/shared/lib/money';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { formatAmountMinor, formatCalendarDateTime } from '@admin/shared/lib/format';

export interface RefundsTableProps {
  refunds: Refund[];
  currency: Currency;
  t: Translate;
  locale: AdminLocale;
}

export function RefundsTable({ refunds, currency, t, locale }: RefundsTableProps) {
  if (refunds.length === 0) {
    return <p className="px-5 py-6 text-sm text-foreground-muted">{t('ui.orders.noRefunds')}</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {refunds.map((refund) => (
        <li key={refund.id} className="flex flex-col gap-1 px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono font-bold">{formatAmountMinor(refund.amount_minor, currency, locale)}</span>
            <StatusBadge area="ui" status={refund.status} />
          </div>
          <p className="text-sm text-foreground">{refund.reason}</p>
          <time className="text-xs text-foreground-muted" dateTime={refund.created_at}>
            {formatCalendarDateTime(refund.created_at, locale)}
          </time>
        </li>
      ))}
    </ul>
  );
}
