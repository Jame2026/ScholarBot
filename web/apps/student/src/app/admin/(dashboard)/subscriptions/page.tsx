import type { Metadata } from 'next';

import { listSubscriptions, SUBSCRIPTION_STATUS_OPTIONS, SubscriptionsTable } from '@admin/features/subscriptions';
import { getTranslator } from '@admin/i18n/request';
import { requireStaff } from '@admin/server/session';
import { FilterBar } from '@admin/shared/components/filter-bar';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { parseListQuery, subscriptionListQuerySchema, type RawSearchParams } from '@admin/shared/lib/filters';
import { can } from '@admin/shared/lib/permissions';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Subscriptions' };

/** Subscriptions with manual activate / cancel, each behind an audited reason. */
export default async function SubscriptionsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseListQuery(subscriptionListQuerySchema, await searchParams);
  const session = await requireStaff();
  const t = await getTranslator();
  const { subscriptions, total, totalPages } = await listSubscriptions(query);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('subscriptions.title')}
        description={t('common.showingRange', {
          from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
          to: Math.min(query.page * query.per_page, total),
          total,
        })}
      />

      <FilterBar
        action={ADMIN_ROUTES.subscriptions}
        searchable={false}
        searchLabel={t('common.search')}
        searchPlaceholder=""
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('common.status'),
            value: query.status,
            allLabel: t('common.all'),
            options: SUBSCRIPTION_STATUS_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <SubscriptionsTable
        subscriptions={subscriptions}
        pageIndex={Math.max(0, query.page - 1)}
        pageSize={query.per_page}
        pageCount={totalPages}
        emptyMessage={t('subscriptions.empty')}
        canManage={can(session.role, 'manage_billing')}
      />
    </div>
  );
}
