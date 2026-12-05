'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/shared/components/url-data-table';
import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { useTranslate } from '@/i18n/locale-provider';
import { totalTokensOf, type LlmRequestLog } from '../types';

export interface LlmRequestsTableProps {
  requests: LlmRequestLog[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

/**
 * LLM request log.
 *
 * Cost arrives as `cost_minor` in USD cents and is rendered through `formatMoney`,
 * so the table cannot drift from the rest of the dashboard's money handling. Token
 * counts are shown in/out plus their sum.
 */
export function LlmRequestsTable({
  requests,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: LlmRequestsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<LlmRequestLog, unknown>[]>(
    () => [
      {
        id: 'model',
        accessorFn: (row) => row.model,
        header: t('llm.requests.columns.model'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="admin-break-anywhere text-sm">{row.original.model}</span>
        ),
      },
      {
        id: 'prompt_version',
        accessorFn: (row) => row.prompt_version,
        header: t('llm.requests.columns.promptVersion'),
        enableSorting: false,
        cell: ({ row }) => (
          <code className="text-xs text-slate-600">{row.original.prompt_version}</code>
        ),
      },
      {
        id: 'tokens',
        accessorFn: (row) => totalTokensOf(row),
        header: t('llm.requests.columns.tokens'),
        enableSorting: false,
        cell: ({ row }) =>
          t('llm.requests.tokensFormat', {
            in: row.original.tokens_in,
            out: row.original.tokens_out,
          }),
      },
      {
        id: 'cost_minor',
        accessorFn: (row) => row.cost_minor,
        header: t('llm.requests.columns.cost'),
        enableSorting: true,
        cell: ({ row }) => (
          <AmountText amountMinor={row.original.cost_minor} currency={row.original.currency} />
        ),
      },
      {
        id: 'latency_ms',
        accessorFn: (row) => row.latency_ms,
        header: t('llm.requests.columns.latency'),
        enableSorting: true,
        cell: ({ row }) => <span>{row.original.latency_ms}</span>,
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('llm.requests.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="llm" status={row.original.status} />,
      },
      {
        id: 'created_at',
        accessorFn: (row) => row.created_at,
        header: t('llm.requests.columns.createdAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} />,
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
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
