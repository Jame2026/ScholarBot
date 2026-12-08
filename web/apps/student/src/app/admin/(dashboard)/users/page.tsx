import type { Metadata } from 'next';

import { listPlans, PlanCard } from '@admin/features/plans';
import { listUsers, USER_ROLE_OPTIONS, USER_STATUS_OPTIONS, UsersTable } from '@admin/features/users';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { FilterBar } from '@admin/shared/components/filter-bar';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { parseListQuery, userListQuerySchema, type RawSearchParams } from '@admin/shared/lib/filters';
import { labelKeyForRole } from '@admin/shared/lib/status';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Users' };

/** Users and plans: the plan row on top, then the filterable user table. */
export default async function UsersPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseListQuery(userListQuerySchema, await searchParams);
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const [{ users, total, totalPages }, plans] = await Promise.all([
    listUsers(query),
    listPlans().catch(() => []),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('users.title')} description={t('common.showingRange', {
        from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
        to: Math.min(query.page * query.per_page, total),
        total,
      })} />

      {plans.length > 0 ? (
        <section aria-labelledby="plans-heading" className="flex flex-col gap-3">
          <h2 id="plans-heading" className="font-display text-lg font-semibold text-foreground">
            {t('ui.users.plans')}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} t={t} locale={locale} featured={plan.tier === 'pro'} />
            ))}
          </div>
        </section>
      ) : null}

      <FilterBar
        action={ADMIN_ROUTES.users}
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('ui.users.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'role',
            label: t('ui.users.roles'),
            value: query.role,
            allLabel: t('common.all'),
            options: USER_ROLE_OPTIONS.map((option) => ({
              value: option.value,
              label: t(labelKeyForRole(option.role)),
            })),
          },
          {
            name: 'status',
            label: t('common.status'),
            value: query.status,
            allLabel: t('common.all'),
            options: USER_STATUS_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <UsersTable
        users={users}
        pageIndex={Math.max(0, query.page - 1)}
        pageSize={query.per_page}
        pageCount={totalPages}
        emptyMessage={t('users.empty')}
      />
    </div>
  );
}
