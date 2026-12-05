import type { AdminPayment } from '@scholarbot/api-client';

import { Card, EmptyState } from '@scholarbot/ui';

import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { getTranslator } from '@/i18n/request';

export interface PaymentsTableProps {
  payments: readonly AdminPayment[];
  emptyMessage: string;
}

/**
 * Payments for an order: provider, provider reference, amount and status.
 * Provider payloads (`raw_response`) are never exposed by the API — only the
 * reference needed for a support ticket.
 */
export async function PaymentsTable({ payments, emptyMessage }: PaymentsTableProps) {
  const t = await getTranslator();

  if (payments.length === 0) {
    return (
      <Card title={t('orders.detail.payments')}>
        <EmptyState title={emptyMessage} />
      </Card>
    );
  }

  return (
    <Card title={t('orders.detail.payments')}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <caption className="sr-only">{t('orders.detail.payments')}</caption>
          <thead className="text-left text-xs font-medium text-slate-600">
            <tr>
              <th scope="col" className="py-2 pr-3">
                {t('orders.detail.provider')}
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('orders.detail.providerRef')}
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('orders.columns.amount')}
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('orders.detail.paymentStatus')}
              </th>
              <th scope="col" className="py-2">
                {t('common.createdAt')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((payment) => (
              <tr key={payment.public_id}>
                <td className="py-2 pr-3">{payment.provider}</td>
                <td className="py-2 pr-3">
                  <code className="admin-break-anywhere text-xs text-slate-700">
                    {payment.provider_ref}
                  </code>
                </td>
                <td className="py-2 pr-3">
                  <AmountText amountMinor={payment.amount_minor} currency={payment.currency} />
                </td>
                <td className="py-2 pr-3">
                  <StatusBadge area="orders" status={payment.status} />
                </td>
                <td className="py-2">
                  <DateTimeText value={payment.created_at} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
