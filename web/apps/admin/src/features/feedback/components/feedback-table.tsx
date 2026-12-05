'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/shared/components/url-data-table';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { useTranslate } from '@/i18n/locale-provider';
import type { FeedbackRow } from '../types';
import { ratingToSlug } from '../types';

export interface FeedbackTableProps {
  feedback: FeedbackRow[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

/** Student feedback on AI answers: rating and free-text comment. */
export function FeedbackTable({
  feedback,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: FeedbackTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<FeedbackRow, unknown>[]>(
    () => [
      {
        id: 'user_name',
        accessorFn: (row) => row.user_name,
        header: t('llm.feedback.columns.user'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-sm">{row.original.user_name || row.original.user_id}</span>
        ),
      },
      {
        id: 'message_id',
        accessorFn: (row) => row.message_id,
        header: t('llm.feedback.columns.messageId'),
        enableSorting: false,
        cell: ({ row }) => (
          <code className="admin-break-anywhere text-xs text-slate-600">
            {row.original.message_id}
          </code>
        ),
      },
      {
        id: 'rating',
        accessorFn: (row) => row.rating,
        header: t('llm.feedback.columns.rating'),
        enableSorting: true,
        cell: ({ row }) => (
          <StatusBadge
            area="llm"
            status={ratingToSlug(row.original.rating)}
            label={
              ratingToSlug(row.original.rating) === 'up'
                ? t('llm.feedback.ratings.up')
                : t('llm.feedback.ratings.down')
            }
          />
        ),
      },
      {
        id: 'comment',
        accessorFn: (row) => row.comment ?? '',
        header: t('llm.feedback.columns.comment'),
        enableSorting: false,
        cell: ({ row }) => (
          <p className="admin-break-anywhere max-w-md whitespace-pre-wrap text-sm text-slate-800">
            {row.original.comment || t('llm.feedback.noComment')}
          </p>
        ),
      },
      {
        id: 'created_at',
        accessorFn: (row) => row.created_at,
        header: t('llm.feedback.columns.createdAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} />,
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={feedback}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
