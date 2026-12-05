import type { Refund } from '@scholarbot/api-client';

import { Card, EmptyState } from '@scholarbot/ui';

import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { getTranslator } from '@/i18n/request';

export interface RefundsTableProps {
  refunds: readonly Refund[];
  emptyMessage: string;
}

/** Refunds issued against an order, with the mandatory staff-authored reason. */
export async function RefundsTable({ refunds, emptyMessage }: RefundsTableProps) {
  const t = await getTranslator();

  if (refunds.length === 0) {
    return (
      <Card title={t('orders.detail.refunds')}>
        <EmptyState title={emptyMessage} />
      </Card>
    );
  }

  return (
    <Card title={t('orders.detail.refunds')}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <caption className="sr-only">{t('orders.detail.refunds')}</caption>
          <thead className="text-left text-xs font-medium text-slate-600">
            <tr>
              <th scope="col" className="py-2 pr-3">
                {t('orders.columns.amount')}
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('orders.detail.refundStatus')}
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('orders.detail.refundReason')}
              </th>
              <th scope="col" className="py-2">
                {t('common.createdAt')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {refunds.map((refund) => (
              <tr key={refund.public_id}>
                <td className="py-2 pr-3">
                  <AmountText amountMinor={refund.amount_minor} currency={refund.currency} />
                </td>
                <td className="py-2 pr-3">
                  <StatusBadge area="orders" status={refund.status} />
                </td>
                <td className="min-w-0 py-2 pr-3">
                  <p className="admin-break-anywhere text-slate-900">{refund.reason}</p>
                </td>
                <td className="py-2">
                  <DateTimeText value={refund.created_at} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
