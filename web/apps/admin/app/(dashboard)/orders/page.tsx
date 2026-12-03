import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { OrdersTable } from '@/features/orders/components/OrdersTable';
import { ORDER_STATUS_OPTIONS } from '@/features/orders/types';
import { listOrders } from '@/features/orders/queries/ordersQueries';
import { orderListQuerySchema, parseListQuery, toSortingState } from '@/lib/filters';
import { getTranslator } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Orders' };

/** Orders list, server-rendered with URL-driven filters and pagination. */
export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(orderListQuerySchema, params);
  const t = await getTranslator();
  const { orders, total, totalPages } = await listOrders(query);

  return (
    <div>
      <PageHeader title={t('orders.title')} description={t('orders.description')} />

      <FilterBar
        action="/orders"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('orders.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('orders.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: ORDER_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.labelKey),
            })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <p className="mb-2 text-xs text-slate-500">
        {t('common.showingRange', {
          from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
          to: Math.min(query.page * query.per_page, total),
          total,
        })}
      </p>

      {orders.length === 0 ? (
        <EmptyState
          title={t('orders.empty')}
          action={
            <Link href="/orders" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <OrdersTable
          orders={orders}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('orders.empty')}
        />
      )}
    </div>
  );
}
