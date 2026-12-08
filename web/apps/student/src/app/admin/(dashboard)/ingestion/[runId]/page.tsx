import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { getIngestionRun, IngestionRunItems } from '@admin/features/ingestion';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { formatDurationMs } from '@admin/shared/lib/audit';
import { formatCalendarDateTime } from '@admin/shared/lib/format';
import { PageHeader } from '@admin/widgets/page-header';
import { StatCard } from '@admin/widgets/stat-grid';

export const metadata: Metadata = { title: 'Ingestion run' };

/** One run: its counters and which document was skipped or failed, and why. */
export default async function IngestionRunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const detail = await getIngestionRun(decodeURIComponent(runId));
  if (!detail) {
    notFound();
  }
  const { run, items } = detail;
  const finished = run.finished_at ? formatCalendarDateTime(run.finished_at, locale) : '—';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${t('ui.ingestion.run')} #${run.id}`}
        description={`${formatCalendarDateTime(run.started_at, locale)} → ${finished}`}
        breadcrumb={
          <Link href={ADMIN_ROUTES.ingestion} className="hover:underline">
            {t('ingestion.title')}
          </Link>
        }
        actions={<StatusBadge area="ui" status={run.status} />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard locale={locale} label={t('ui.ingestion.documents')} value={run.documents_seen} />
        <StatCard locale={locale} label={t('ui.ingestion.created')} value={run.created} tone="success" />
        <StatCard locale={locale} label={t('ui.ingestion.updated')} value={run.updated} />
        <StatCard
          locale={locale}
          label={t('ui.ingestion.skipped')}
          value={run.skipped}
          tone={run.skipped > 0 ? 'warning' : 'default'}
        />
        <StatCard locale={locale} label={t('ui.ingestion.duration')} value={formatDurationMs(run.duration_ms)} mono />
      </div>

      {run.error_summary ? (
        <p role="note" className="rounded-xl bg-warning-container px-4 py-3 text-sm text-warning-600">
          <span className="font-semibold">{t('ui.ingestion.errorSummary')}: </span>
          {run.error_summary}
        </p>
      ) : null}

      <Panel flush title={t('ui.ingestion.items')}>
        <IngestionRunItems items={items} t={t} />
      </Panel>
    </div>
  );
}
