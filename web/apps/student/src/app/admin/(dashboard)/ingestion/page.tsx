import type { Metadata } from 'next';

import { IngestionRunsTable, listIngestionRuns } from '@admin/features/ingestion';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { formatDurationMs } from '@admin/shared/lib/audit';
import { baseListQuerySchema, parseListQuery, type RawSearchParams } from '@admin/shared/lib/filters';
import { PageHeader } from '@admin/widgets/page-header';
import { StatCard } from '@admin/widgets/stat-grid';

export const metadata: Metadata = { title: 'Ingestion' };

/** Ingestion runs: KPI row from the latest run, then every run with its counters. */
export default async function IngestionPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseListQuery(baseListQuerySchema, await searchParams);
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const { runs, total, totalPages, publishedLessons } = await listIngestionRuns(query);
  const latest = query.page === 1 ? (runs[0] ?? null) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('ingestion.title')} description={t('ui.ingestion.workerHint')} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard locale={locale} label={t('ui.ingestion.publishedLessons')} value={publishedLessons} tone="success" />
        <StatCard locale={locale} label={t('ui.ingestion.runsTotal')} value={total} />
        <StatCard
          locale={locale}
          label={t('ui.ingestion.skippedLatest')}
          value={latest ? latest.skipped : null}
          tone={latest && latest.skipped > 0 ? 'warning' : 'default'}
          hint={latest?.error_summary ?? undefined}
        />
        <StatCard
          locale={locale}
          label={t('ui.ingestion.lastDuration')}
          value={latest ? formatDurationMs(latest.duration_ms) : null}
          mono
        />
      </div>

      <IngestionRunsTable
        runs={runs}
        pageIndex={Math.max(0, query.page - 1)}
        pageSize={query.per_page}
        pageCount={totalPages}
        emptyMessage={t('ui.dashboard.noRuns')}
      />
    </div>
  );
}
