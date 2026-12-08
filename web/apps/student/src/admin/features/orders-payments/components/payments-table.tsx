import type { AdminPayment } from '@scholarbot/api-client';

import type { AdminLocale, Translate } from '@admin/i18n/messages';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { formatAmountMinor, formatCalendarDateTime } from '@admin/shared/lib/format';

export interface PaymentsTableProps {
  payments: AdminPayment[];
  t: Translate;
  locale: AdminLocale;
}

/** Gateway attempts for one order, with the provider reference staff reconcile on. */
export function PaymentsTable({ payments, t, locale }: PaymentsTableProps) {
  if (payments.length === 0) {
    return <p className="px-5 py-6 text-sm text-foreground-muted">{t('ui.orders.noPayments')}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-surface-muted text-xs text-foreground-muted">
          <tr>
            <th scope="col" className="px-5 py-3 text-start font-medium">{t('ui.orders.gateway')}</th>
            <th scope="col" className="px-5 py-3 text-start font-medium">{t('ui.orders.providerRef')}</th>
            <th scope="col" className="px-5 py-3 text-start font-medium">{t('ui.orders.amount')}</th>
            <th scope="col" className="px-5 py-3 text-start font-medium">{t('ui.orders.paidAt')}</th>
            <th scope="col" className="px-5 py-3 text-start font-medium">{t('common.status')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {payments.map((payment) => (
            <tr key={payment.id}>
              <td className="px-5 py-3 font-semibold uppercase">{payment.provider}</td>
              <td className="admin-break-anywhere px-5 py-3 font-mono text-xs">{payment.provider_ref}</td>
              <td className="px-5 py-3 font-mono">
                {formatAmountMinor(payment.amount_minor, payment.currency, locale)}
              </td>
              <td className="px-5 py-3">
                {payment.paid_at ? formatCalendarDateTime(payment.paid_at, locale) : '—'}
              </td>
              <td className="px-5 py-3">
                <StatusBadge area="ui" status={payment.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
