'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { AdminUser } from '@scholarbot/api-client';

import { StatusBadge } from '@/shared/components/status-badge';
import { UrlDataTable } from '@/shared/components/url-data-table';
import { useTranslate } from '@/i18n/locale-provider';
import { DateTimeText } from '@/shared/components/date-time-text';
import { labelKeyForRole } from '@/shared/lib/status';

export interface UsersTableProps {
  users: AdminUser[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

function displayName(user: AdminUser): string {
  return [user.first_name, user.last_name].filter(Boolean).join(' ');
}

/**
 * Users table.
 *
 * Columns are defined client-side (they contain render functions, which cannot
 * cross the Server/Client boundary), while the data itself is server-rendered and
 * passed in as plain JSON. Column `id`s deliberately match the API's sortable
 * fields so a header click produces a valid `?sort=` value.
 */
export function UsersTable({
  users,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: UsersTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AdminUser, unknown>[]>(
    () => [
      {
        id: 'display_name',
        accessorFn: (row) => displayName(row),
        header: t('users.columns.name'),
        enableSorting: true,
        cell: ({ row }) => (
          <Link
            href={`/users/${encodeURIComponent(row.original.public_id)}`}
            className="font-medium text-blue-700 hover:underline"
          >
            {displayName(row.original) || row.original.public_id}
          </Link>
        ),
      },
      {
        id: 'public_id',
        accessorFn: (row) => row.public_id,
        header: t('users.columns.publicId'),
        enableSorting: false,
        cell: ({ getValue }) => (
          <code className="admin-break-anywhere text-xs text-slate-600">{String(getValue())}</code>
        ),
      },
      {
        id: 'role',
        accessorFn: (row) => row.role,
        header: t('users.columns.role'),
        enableSorting: false,
        cell: ({ row }) => <span>{t(labelKeyForRole(row.original.role))}</span>,
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('users.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="users" status={row.original.status} />,
      },
      {
        id: 'telegram_username',
        accessorFn: (row) => row.telegram_username ?? '',
        header: t('users.columns.telegramUsername'),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.telegram_username ? (
            <span>@{row.original.telegram_username}</span>
          ) : (
            <span className="text-slate-400">{t('common.none')}</span>
          ),
      },
      {
        id: 'last_seen_at',
        accessorFn: (row) => row.last_seen_at ?? '',
        header: t('users.columns.lastSeen'),
        enableSorting: true,
        cell: ({ row }) => (
          <DateTimeText value={row.original.last_seen_at} fallback={t('common.none')} />
        ),
      },
      {
        id: 'created_at',
        accessorFn: (row) => row.created_at,
        header: t('users.columns.createdAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} dateOnly />,
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={users}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
