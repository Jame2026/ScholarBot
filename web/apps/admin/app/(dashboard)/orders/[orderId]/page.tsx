import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { DateTimeText } from '@/components/DateTimeText';
import { PageHeader } from '@/components/PageHeader';
import { OrderSummaryCard } from '@/features/orders/components/OrderSummaryCard';
import { OrderTimeline } from '@/features/orders/components/OrderTimeline';
import { PaymentsTable } from '@/features/orders/components/PaymentsTable';
import { RefundOrderDialog } from '@/features/orders/components/RefundOrderDialog';
import { RefundsTable } from '@/features/orders/components/RefundsTable';
import { getOrder } from '@/features/orders/queries/ordersQueries';
import { getTranslator } from '@/lib/i18n';
import { sumMinor, toMinorValue } from '@/lib/money';
import { can } from '@/lib/permissions';
import { requireStaff } from '@/lib/session';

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
