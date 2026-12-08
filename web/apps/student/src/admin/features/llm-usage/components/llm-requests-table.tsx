'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { LlmRequestLog } from '@scholarbot/api-client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';
import { formatMicroUsd } from '../types';

export interface LlmRequestsTableProps {
  requests: LlmRequestLog[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
}

export function LlmRequestsTable({ requests, pageIndex, pageSize, pageCount, emptyMessage }: LlmRequestsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<LlmRequestLog, unknown>[]>(
    () => [
      {
        id: 'request',
        header: t('ui.llm.request'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-mono text-xs font-bold text-brand-600">#{row.original.id}</span>
            <DateTimeText value={row.original.created_at} className="text-xs text-foreground-muted" />
          </div>
        ),
      },
      {
        id: 'model',
        header: t('ui.llm.model'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-mono text-xs">{row.original.prompt_version}</span>
            <span className="text-xs text-foreground-muted">
              {row.original.provider} · {row.original.model}
            </span>
          </div>
        ),
      },
      {
        id: 'tokens',
        header: t('ui.llm.tokens'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {t('ui.llm.tokensValue', { in: row.original.input_tokens, out: row.original.output_tokens })}
          </span>
        ),
      },
      {
        id: 'latency',
        header: t('ui.llm.latency'),
        enableSorting: false,
        cell: ({ row }) => <span className="font-mono text-sm">{row.original.latency_ms} ms</span>,
      },
      {
        id: 'cost',
        header: t('ui.llm.cost'),
        enableSorting: false,
        cell: ({ row }) => <span className="font-mono text-sm">{formatMicroUsd(row.original.cost_micro_usd)}</span>,
      },
      {
        id: 'status',
        header: t('common.status'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge area="ui" status={row.original.status} />
            {row.original.error ? (
              <span className="admin-break-anywhere text-xs text-danger-500">{row.original.error}</span>
            ) : null}
          </div>
        ),
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={requests}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.id}
    />
  );
}
