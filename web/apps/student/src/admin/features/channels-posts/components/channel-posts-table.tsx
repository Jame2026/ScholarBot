'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { ChannelPost } from '@scholarbot/api-client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';

export interface ChannelPostsTableProps {
  posts: ChannelPost[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
}

/** Scheduled Telegram channel posts; the bot worker sends them. */
export function ChannelPostsTable({ posts, pageIndex, pageSize, pageCount, emptyMessage }: ChannelPostsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<ChannelPost, unknown>[]>(
    () => [
      {
        id: 'post',
        header: t('ui.channel.body'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex max-w-xl flex-col gap-1">
            <span className="font-mono text-xs text-foreground-muted">
              #{row.original.id} · {row.original.kind}
            </span>
            <p className="admin-break-anywhere line-clamp-3 text-sm text-foreground">{row.original.body_km}</p>
          </div>
        ),
      },
      {
        id: 'scheduled_at',
        header: t('ui.channel.scheduledAt'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.scheduled_at} className="text-sm" />,
      },
      {
        id: 'sent_at',
        header: t('ui.channel.sentAt'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.sent_at} fallback="—" className="text-sm" />,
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
      data={posts}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.id}
    />
  );
}
