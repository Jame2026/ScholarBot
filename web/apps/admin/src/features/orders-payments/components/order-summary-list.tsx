import Link from 'next/link';

import { Card, EmptyState } from '@scholarbot/ui';

import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import type { AdminOrder } from '../types';
import { getTranslator } from '@/i18n/request';

export interface OrderSummaryListProps {
  orders: readonly AdminOrder[];
  emptyMessage: string;
}

/**
 * Compact order list embedded on the user detail page.
 *
 * A real `<table>` (not divs) so the column relationships survive screen readers;
 * the whole row links to the order for the full timeline and refund view.
 */
export async function OrderSummaryList({ orders, emptyMessage }: OrderSummaryListProps) {
  const t = await getTranslator();

  if (orders.length === 0) {
    return (
      <Card>
        <EmptyState title={emptyMessage} />
      </Card>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <caption className="sr-only">{t('users.detail.orders')}</caption>
        <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
          <tr>
            <th scope="col" className="px-3 py-2">
              {t('users.detail.orderId')}
            </th>
            <th scope="col" className="px-3 py-2">
              {t('users.detail.plan')}
            </th>
            <th scope="col" className="px-3 py-2">
              {t('users.detail.amount')}
            </th>
            <th scope="col" className="px-3 py-2">
              {t('users.detail.orderStatus')}
            </th>
            <th scope="col" className="px-3 py-2">
              {t('common.createdAt')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {orders.map((order) => (
            <tr key={order.public_id} className="hover:bg-slate-50">
              <td className="px-3 py-2">
                <Link
                  href={`/orders/${encodeURIComponent(order.public_id)}`}
                  className="text-blue-700 hover:underline"
                >
                  <code className="admin-break-anywhere text-xs">{order.public_id}</code>
                </Link>
              </td>
              <td className="px-3 py-2">{order.plan_code}</td>
              <td className="px-3 py-2">
                <AmountText amountMinor={order.amount_minor} currency={order.currency} />
              </td>
              <td className="px-3 py-2">
                <StatusBadge area="orders" status={order.status} />
              </td>
              <td className="px-3 py-2">
                <DateTimeText value={order.created_at} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
