import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { DateTimeText } from '@/shared/components/date-time-text';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { OrderSummaryCard } from '@/features/orders-payments/components/order-summary-card';
import { OrderTimeline } from '@/features/orders-payments/components/order-timeline';
import { PaymentsTable } from '@/features/orders-payments/components/payments-table';
import { RefundOrderDialog } from '@/features/orders-payments/components/refund-order-dialog';
import { RefundsTable } from '@/features/orders-payments/components/refunds-table';
import { getOrder } from '@/features/orders-payments/queries/orders-queries';
import { getTranslator } from '@/i18n/request';
import { sumMinor, toMinorValue } from '@/shared/lib/money';
import { can } from '@/shared/lib/permissions';
import { requireStaff } from '@/server/session';

export const metadata: Metadata = { title: 'Order' };

/**
 * Order detail: summary, status timeline, payments (with provider references) and
 * refunds, plus the refund action.
 *
 * The refund button is only rendered for admins on a paid order with a remaining
 * balance. That is UX, not security: the Server Action re-reads the order and
 * re-checks role, status and balance from the backend.
 */
export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const session = await requireStaff();
  const t = await getTranslator();
  const order = await getOrder(decodeURIComponent(orderId));

  if (!order) {
    notFound();
  }

  const orderMinor = toMinorValue(order.amount_minor) ?? 0;
  const refundedMinor = sumMinor(
    order.refunds.map((refund) => toMinorValue(refund.amount_minor) ?? 0),
  );
  const remainingMinor = Math.max(0, orderMinor - refundedMinor);
  const canManage = can(session.role, 'manage_billing');
  const refundable = canManage && order.status === 'paid' && remainingMinor > 0;
  const currency = order.currency === 'KHR' ? 'KHR' : 'USD';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={order.public_id}
        breadcrumb={
          <Link href="/orders" className="hover:underline">
            {t('orders.title')}
          </Link>
        }
        actions={
          refundable ? (
            <RefundOrderDialog
              orderId={order.public_id}
              currency={currency}
              remainingMinor={remainingMinor}
            />
          ) : (
            <span className="text-xs text-slate-500">
              {canManage ? t('orders.refund.notRefundable') : t('common.readOnlyRole')}
            </span>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <OrderSummaryCard order={order} />
        <OrderTimeline order={order} />
      </div>

      <PaymentsTable payments={order.payments} emptyMessage={t('orders.detail.noPayments')} />
      <RefundsTable refunds={order.refunds} emptyMessage={t('orders.detail.noRefunds')} />

      <p className="text-xs text-slate-400">
        {t('common.createdAt')}: <DateTimeText value={order.created_at} />
      </p>
    </div>
  );
}
