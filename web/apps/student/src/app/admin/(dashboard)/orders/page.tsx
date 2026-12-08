import type { Metadata } from 'next';

import { getOrder, listOrders, ORDER_STATUS_OPTIONS, OrdersTable, RefundPanel } from '@admin/features/orders-payments';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { requireStaff } from '@admin/server/session';
import { FilterBar } from '@admin/shared/components/filter-bar';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import {
  flattenSearchParams,
  orderListQuerySchema,
  parseListQuery,
  type RawSearchParams,
} from '@admin/shared/lib/filters';
import { can } from '@admin/shared/lib/permissions';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Orders' };

/** Orders table with a refund side panel for the order picked via `?order=`. */
export default async function OrdersPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const raw = await searchParams;
  const query = parseListQuery(orderListQuerySchema, raw);
  const selectedId = flattenSearchParams(raw).order ?? null;
  const session = await requireStaff();
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const [{ orders, total, totalPages }, selected] = await Promise.all([
    listOrders(query),
    selectedId ? getOrder(selectedId) : Promise.resolve(null),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('orders.title')}
        description={t('common.showingRange', {
          from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
          to: Math.min(query.page * query.per_page, total),
          total,
        })}
      />

      <FilterBar
        action={ADMIN_ROUTES.orders}
        searchable={false}
        searchLabel={t('common.search')}
        searchPlaceholder={t('orders.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('common.status'),
            value: query.status,
            allLabel: t('common.all'),
            options: ORDER_STATUS_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <OrdersTable
            orders={orders}
            pageIndex={Math.max(0, query.page - 1)}
            pageSize={query.per_page}
            pageCount={totalPages}
            emptyMessage={t('orders.empty')}
            selectedId={selected?.order_public_id ?? null}
          />
        </div>
        <div className="lg:col-span-4">
          <RefundPanel
            order={selected}
            canRefund={can(session.role, 'manage_billing')}
            t={t}
            locale={locale}
          />
        </div>
      </div>
    </div>
  );
}
