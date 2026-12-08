import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { getOrder, PaymentsTable, RefundPanel, RefundsTable } from '@admin/features/orders-payments';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { requireStaff } from '@admin/server/session';
import { DetailGrid } from '@admin/shared/components/detail-grid';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { formatAmountMinor, formatCalendarDateTime } from '@admin/shared/lib/format';
import { can } from '@admin/shared/lib/permissions';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Order' };

/** One order: summary, payment attempts, refunds, and the refund action. */
export default async function OrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const session = await requireStaff();
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const order = await getOrder(decodeURIComponent(orderId));
  if (!order) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={formatAmountMinor(order.amount_minor, order.currency, locale)}
        description={order.order_public_id}
        breadcrumb={
          <Link href={ADMIN_ROUTES.orders} className="hover:underline">
            {t('orders.title')}
          </Link>
        }
        actions={<StatusBadge area="ui" status={order.status} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <Panel title={t('ui.orders.order')}>
            <DetailGrid
              fields={[
                {
                  label: t('ui.orders.user'),
                  value: order.user_public_id ? (
                    <Link
                      href={ADMIN_ROUTES.user(order.user_public_id)}
                      className="font-mono text-xs text-brand-600 hover:underline"
                    >
                      {order.user_public_id}
                    </Link>
                  ) : (
                    t('common.unknown')
                  ),
                },
                { label: t('ui.orders.created'), value: formatCalendarDateTime(order.created_at, locale) },
                { label: t('ui.orders.expires'), value: formatCalendarDateTime(order.expires_at, locale) },
                { label: t('common.currency'), value: order.currency },
              ]}
            />
          </Panel>
          <Panel flush title={t('ui.orders.payments')}>
            <PaymentsTable payments={order.payments} t={t} locale={locale} />
          </Panel>
          <Panel flush title={t('ui.orders.refunds')}>
            <RefundsTable refunds={order.refunds} currency={order.currency} t={t} locale={locale} />
          </Panel>
        </div>
        <div className="lg:col-span-4">
          <RefundPanel order={order} canRefund={can(session.role, 'manage_billing')} t={t} locale={locale} />
        </div>
      </div>
    </div>
  );
}
