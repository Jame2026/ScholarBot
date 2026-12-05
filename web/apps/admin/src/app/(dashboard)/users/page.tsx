import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/shared/components/filter-bar';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { UsersTable } from '@/features/users/components/users-table';
import { listUsers } from '@/features/users/queries/users-queries';
import { USER_ROLE_OPTIONS, USER_STATUS_OPTIONS } from '@/features/users/types';
import { parseListQuery, toSortingState, userListQuerySchema } from '@/shared/lib/filters';
import { getTranslator } from '@/i18n/request';

export const metadata: Metadata = { title: 'Users' };

/**
 * Users list (Server Component).
 *
 * The only client code on this page is the table's pagination/sorting handler and
 * the locale-aware cell renderers; the rows themselves are server-rendered from
 * the parsed `searchParams`.
 */
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(userListQuerySchema, params);
  const t = await getTranslator();
  const { users, total, totalPages } = await listUsers(query);

  return (
    <div>
      <PageHeader title={t('users.title')} description={t('users.description')} />

      <FilterBar
        action="/users"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('users.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'role',
            label: t('users.filterRole'),
            value: query.role,
            allLabel: t('common.all'),
            options: USER_ROLE_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
          },
          {
            name: 'status',
            label: t('users.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: USER_STATUS_OPTIONS.map((option) => ({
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

      {users.length === 0 ? (
        <EmptyState
          title={t('users.empty')}
          action={
            <Link href="/users" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <UsersTable
          users={users}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('users.empty')}
        />
      )}
    </div>
  );
}
