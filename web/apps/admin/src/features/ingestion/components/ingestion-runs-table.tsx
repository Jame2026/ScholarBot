'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/shared/components/url-data-table';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { useTranslate } from '@/i18n/locale-provider';
import type { IngestionRun } from '../types';

export interface IngestionRunsTableProps {
  runs: IngestionRun[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

/** Ingestion runs list with per-run success/failure counters. */
export function IngestionRunsTable({
  runs,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: IngestionRunsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<IngestionRun, unknown>[]>(
    () => [
      {
        id: 'public_id',
        accessorFn: (row) => row.public_id,
        header: t('ingestion.columns.runId'),
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/ingestion/${encodeURIComponent(row.original.public_id)}`}
            className="font-medium text-blue-700 hover:underline"
          >
            <code className="admin-break-anywhere text-xs">{row.original.public_id}</code>
          </Link>
        ),
      },
      {
        id: 'source',
        accessorFn: (row) => row.source,
        header: t('ingestion.columns.source'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="admin-break-anywhere text-sm">{row.original.source}</span>
        ),
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('ingestion.columns.status'),
        enableSorting: true,
        cell: ({ row }) => <StatusBadge area="ingestion" status={row.original.status} />,
      },
      {
        id: 'items',
        accessorFn: (row) => row.items_total,
        header: t('ingestion.columns.items'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-sm">
            <span className="text-emerald-700">{row.original.items_succeeded}</span>
            {' / '}
            <span className="text-red-700">{row.original.items_failed}</span>
            {' / '}
            <span>{row.original.items_total}</span>
          </span>
        ),
      },
      {
        id: 'started_at',
        accessorFn: (row) => row.started_at,
        header: t('ingestion.columns.startedAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.started_at} />,
      },
      {
        id: 'finished_at',
        accessorFn: (row) => row.finished_at ?? '',
        header: t('ingestion.columns.finishedAt'),
        enableSorting: true,
        cell: ({ row }) => (
          <DateTimeText value={row.original.finished_at} fallback={t('common.none')} />
        ),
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
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
