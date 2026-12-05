import type { AdminOrderDetail } from '@scholarbot/api-client';

import { Card } from '@scholarbot/ui';

import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { DetailGrid } from '@/shared/components/detail-grid';
import { StatusBadge } from '@/shared/components/status-badge';
import { getTranslator } from '@/i18n/request';
import { sumMinor, toMinorValue } from '@/shared/lib/money';

export interface OrderSummaryCardProps {
  order: AdminOrderDetail;
}

/** Order facts plus the refundable balance the refund dialog is bounded by. */
export async function OrderSummaryCard({ order }: OrderSummaryCardProps) {
  const t = await getTranslator();
  const orderMinor = toMinorValue(order.amount_minor) ?? 0;
  const refundedMinor = sumMinor(
    order.refunds.map((refund) => toMinorValue(refund.amount_minor) ?? 0),
  );
  const remainingMinor = Math.max(0, orderMinor - refundedMinor);

  return (
    <Card title={t('orders.detail.summary')}>
      <DetailGrid
        fields={[
          {
            label: t('orders.columns.publicId'),
            value: <code className="admin-break-anywhere text-xs">{order.public_id}</code>,
          },
          { label: t('orders.detail.user'), value: order.user_name || order.user_id },
          { label: t('orders.detail.plan'), value: order.plan_code },
          {
            label: t('orders.columns.amount'),
            value: <AmountText amountMinor={order.amount_minor} currency={order.currency} />,
          },
          { label: t('orders.columns.status'), value: <StatusBadge area="orders" status={order.status} /> },
          { label: t('orders.detail.created'), value: <DateTimeText value={order.created_at} /> },
          {
            label: t('orders.detail.paidAt'),
            value: <DateTimeText value={order.paid_at} fallback={t('common.none')} />,
          },
          {
            label: t('orders.detail.refundedTotal'),
            value: <AmountText amountMinor={refundedMinor} currency={order.currency} />,
          },
          {
            label: t('orders.detail.refundableRemaining'),
            value: <AmountText amountMinor={remainingMinor} currency={order.currency} />,
          },
          {
            label: t('orders.detail.paymentCount'),
            value: String(order.payments.length),
          },
          {
            label: t('orders.detail.refundCount'),
            value: String(order.refunds.length),
          },
        ]}
      />
    </Card>
  );
}
