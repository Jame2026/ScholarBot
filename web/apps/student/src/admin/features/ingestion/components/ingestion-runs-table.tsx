'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { formatDurationMs } from '@admin/shared/lib/audit';
import type { IngestionRun } from '../types';

export interface IngestionRunsTableProps {
  runs: IngestionRun[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
}

function Count({ value, tone }: { value: number; tone?: string }) {
  return <span className={`font-mono tabular-nums ${value > 0 && tone ? tone : ''}`}>{value}</span>;
}

/** Ingestion runs with their per-run document counters. */
export function IngestionRunsTable({ runs, pageIndex, pageSize, pageCount, emptyMessage }: IngestionRunsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<IngestionRun, unknown>[]>(
    () => [
      {
        id: 'id',
        header: t('ui.ingestion.run'),
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={ADMIN_ROUTES.ingestionRun(row.original.id)}
            className="font-mono font-bold text-brand-600 hover:underline"
          >
            #{row.original.id}
          </Link>
        ),
      },
      {
        id: 'started_at',
        header: t('ui.ingestion.startedAt'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.started_at} className="text-sm" />,
      },
      {
        id: 'documents',
        header: t('ui.ingestion.documents'),
        enableSorting: false,
        cell: ({ row }) => <Count value={row.original.documents_seen} />,
      },
      {
        id: 'created_updated',
        header: `${t('ui.ingestion.created')} / ${t('ui.ingestion.updated')}`,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono tabular-nums">
            <span className="text-success-500">+{row.original.created}</span>
            {' / '}
            <span className="text-info-500">~{row.original.updated}</span>
          </span>
        ),
      },
      {
        id: 'skipped',
        header: t('ui.ingestion.skipped'),
        enableSorting: false,
        cell: ({ row }) => <Count value={row.original.skipped} tone="text-warning-500" />,
      },
      {
        id: 'duration',
        header: t('ui.ingestion.duration'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-sm">{formatDurationMs(row.original.duration_ms)}</span>
        ),
      },
      {
        id: 'status',
        header: t('common.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="ui" status={row.original.status} />,
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={runs}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.id}
    />
  );
}
