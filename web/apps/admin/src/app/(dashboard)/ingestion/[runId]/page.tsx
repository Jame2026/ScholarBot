import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { Card } from '@scholarbot/ui';

import { DateTimeText } from '@/shared/components/date-time-text';
import { DetailGrid } from '@/shared/components/detail-grid';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { StatusBadge } from '@/shared/components/status-badge';
import { IngestionRunItems } from '@/features/ingestion/components/ingestion-run-items';
import { RefreshIngestionButton } from '@/features/ingestion/components/refresh-ingestion-button';
import { getIngestionRun } from '@/features/ingestion/queries/ingestion-queries';
import { isRunInProgress } from '@/features/ingestion/types';
import { getTranslator } from '@/i18n/request';
import { can } from '@/shared/lib/permissions';
import { requireStaff } from '@/server/session';

export const metadata: Metadata = { title: 'Ingestion run' };

/**
 * Ingestion run detail: counters plus the per-document items with status and
 * message. This is where an operator finds out *which* document was skipped and
 * why — the run itself only carries counters.
 */
export default async function IngestionRunDetailPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  const session = await requireStaff();
  const t = await getTranslator();
  const run = await getIngestionRun(decodeURIComponent(runId));

  if (!run) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={run.public_id}
        breadcrumb={
          <Link href="/ingestion" className="hover:underline">
            {t('ingestion.title')}
          </Link>
        }
        actions={
          can(session.role, 'view_operations') && isRunInProgress(run) ? (
            <RefreshIngestionButton runId={run.public_id} />
          ) : null
        }
      />

      <Card title={t('ingestion.detail.counters')}>
        <DetailGrid
          fields={[
            {
              label: t('ingestion.columns.status'),
              value: <StatusBadge area="ingestion" status={run.status} />,
            },
            { label: t('ingestion.detail.source'), value: run.source },
            {
              label: t('ingestion.detail.itemsTotal'),
              value: String(run.items_total),
            },
            {
              label: t('ingestion.detail.itemsSucceeded'),
              value: String(run.items_succeeded),
            },
            { label: t('ingestion.detail.itemsFailed'), value: String(run.items_failed) },
            {
              label: t('ingestion.detail.startedAt'),
              value: <DateTimeText value={run.started_at} />,
            },
            {
              label: t('ingestion.detail.finishedAt'),
              value: <DateTimeText value={run.finished_at} fallback={t('common.none')} />,
            },
          ]}
        />
      </Card>

      <IngestionRunItems run={run} items={run.items} />
    </div>
  );
}
