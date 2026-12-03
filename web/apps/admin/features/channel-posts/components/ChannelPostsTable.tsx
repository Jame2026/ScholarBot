'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/components/UrlDataTable';
import { DateTimeText } from '@/components/DateTimeText';
import { StatusBadge } from '@/components/StatusBadge';
import { useTranslate } from '@/components/LocaleProvider';
import { DispatchChannelPostDialog } from '@/features/channel-posts/components/DispatchChannelPostDialog';
import { bodyPreview, isDispatchable, type ChannelPost } from '@/features/channel-posts/types';

export interface ChannelPostsTableProps {
  posts: ChannelPost[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
  canDispatch: boolean;
}

/** Channel posts with dispatch actions for not-yet-sent posts. */
export function ChannelPostsTable({
  posts,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
  canDispatch,
}: ChannelPostsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<ChannelPost, unknown>[]>(
    () => [
      {
        id: 'body',
        accessorFn: (row) => row.body,
        header: t('channelPosts.columns.body'),
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/channel-posts/${encodeURIComponent(row.original.public_id)}`}
            className="admin-break-anywhere block max-w-md text-sm text-blue-700 hover:underline"
            title={row.original.body}
          >
            {bodyPreview(row.original.body)}
          </Link>
        ),
      },
      {
        id: 'scheduled_at',
        accessorFn: (row) => row.scheduled_at ?? '',
        header: t('channelPosts.columns.scheduledAt'),
        enableSorting: true,
        cell: ({ row }) => (
          <DateTimeText value={row.original.scheduled_at} fallback={t('common.none')} />
        ),
      },
      {
        id: 'dispatched_at',
        accessorFn: (row) => row.dispatched_at ?? '',
        header: t('channelPosts.columns.dispatchedAt'),
        enableSorting: true,
        cell: ({ row }) => (
          <DateTimeText value={row.original.dispatched_at} fallback={t('common.none')} />
        ),
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('channelPosts.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="channelPosts" status={row.original.status} />,
      },
      {
        id: 'actions',
        header: t('common.actions'),
        enableSorting: false,
        cell: ({ row }) =>
          canDispatch && isDispatchable(row.original) ? (
            <DispatchChannelPostDialog postId={row.original.public_id} />
          ) : (
            <span className="text-xs text-slate-400">
              {canDispatch ? t('common.none') : t('common.readOnlyRole')}
            </span>
          ),
      },
    ],
    [canDispatch, t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={posts}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
