import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/shared/components/filter-bar';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { IngestionRunsTable } from '@/features/ingestion/components/ingestion-runs-table';
import { INGESTION_STATUS_OPTIONS } from '@/features/ingestion/types';
import { listIngestionRuns } from '@/features/ingestion/queries/ingestion-queries';
import { ingestionListQuerySchema, parseListQuery, toSortingState } from '@/shared/lib/filters';
import { getTranslator } from '@/i18n/request';

export const metadata: Metadata = { title: 'Ingestion' };

/** Ingestion runs list. */
export default async function IngestionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(ingestionListQuerySchema, params);
  const t = await getTranslator();
  const { runs, total, totalPages } = await listIngestionRuns(query);

  return (
    <div>
      <PageHeader title={t('ingestion.title')} description={t('ingestion.description')} />

      <FilterBar
        action="/ingestion"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('ingestion.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('ingestion.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: INGESTION_STATUS_OPTIONS.map((option) => ({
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

      {runs.length === 0 ? (
        <EmptyState
          title={t('ingestion.empty')}
          action={
            <Link href="/ingestion" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <IngestionRunsTable
          runs={runs}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('ingestion.empty')}
        />
      )}
    </div>
  );
}
