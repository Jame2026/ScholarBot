'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { FeedbackRow } from '@scholarbot/api-client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';

export interface FeedbackTableProps {
  feedback: FeedbackRow[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
}

export function FeedbackTable({ feedback, pageIndex, pageSize, pageCount, emptyMessage }: FeedbackTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<FeedbackRow, unknown>[]>(
    () => [
      {
        id: 'rating',
        header: t('ui.llm.rating'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="ui" status={row.original.rating} />,
      },
      {
        id: 'answer',
        header: t('ui.llm.answer'),
        enableSorting: false,
        cell: ({ row }) => (
          <p className="admin-break-anywhere line-clamp-3 max-w-xl text-sm text-foreground">{row.original.content}</p>
        ),
      },
      {
        id: 'comment',
        header: t('ui.llm.comment'),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.comment ? (
            <span className="text-sm">{row.original.comment}</span>
          ) : (
            <span className="text-xs text-foreground-muted">{t('ui.llm.noComment')}</span>
          ),
      },
      {
        id: 'created_at',
        header: t('common.createdAt'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} className="text-sm" />,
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
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.id}
    />
  );
}
