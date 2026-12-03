import type { AdminSubscription } from '@scholarbot/api-client';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { SubscriptionsTable } from '@/features/subscriptions/components/SubscriptionsTable';
import { listSubscriptions } from '@/features/subscriptions/queries/subscriptionsQueries';
import { SUBSCRIPTION_STATUS_OPTIONS } from '@/features/subscriptions/types';
import { parseListQuery, subscriptionListQuerySchema, toSortingState } from '@/lib/filters';
import { getTranslator } from '@/lib/i18n';
import { can } from '@/lib/permissions';
import { requireStaff } from '@/lib/session';

import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Subscriptions' };

/** Subscriptions list with role-gated manual activate/cancel actions. */
export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(subscriptionListQuerySchema, params);
  const session = await requireStaff();
  const t = await getTranslator();
  const { subscriptions, total, totalPages } = await listSubscriptions(query);

  return (
    <div>
      <PageHeader title={t('subscriptions.title')} description={t('subscriptions.description')} />

      <FilterBar
        action="/subscriptions"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('subscriptions.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('subscriptions.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: SUBSCRIPTION_STATUS_OPTIONS.map((option) => ({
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

      {subscriptions.length === 0 ? (
        <EmptyState
          title={t('subscriptions.empty')}
          action={
            <Link
              href="/subscriptions"
              className="text-sm font-medium text-blue-700 hover:underline"
            >
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <SubscriptionsTable
          subscriptions={subscriptions as AdminSubscription[]}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('subscriptions.empty')}
          canManage={can(session.role, 'manage_billing')}
        />
      )}
    </div>
  );
}
