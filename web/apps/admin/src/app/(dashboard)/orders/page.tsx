import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/shared/components/filter-bar';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { OrdersTable } from '@/features/orders-payments/components/orders-table';
import { ORDER_STATUS_OPTIONS } from '@/features/orders-payments/types';
import { listOrders } from '@/features/orders-payments/queries/orders-queries';
import { orderListQuerySchema, parseListQuery, toSortingState } from '@/shared/lib/filters';
import { getTranslator } from '@/i18n/request';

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
