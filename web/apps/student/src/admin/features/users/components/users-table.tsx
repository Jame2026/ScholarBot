'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { AdminUser } from '@scholarbot/api-client';
import { Button } from '@scholarbot/ui';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { displayUserName } from '../types';
import { RoleChips } from './role-chips';

export interface UsersTableProps {
  users: AdminUser[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
}

export function UsersTable({ users, pageIndex, pageSize, pageCount, emptyMessage }: UsersTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AdminUser, unknown>[]>(
    () => [
      {
        id: 'user',
        header: t('ui.users.student'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="font-semibold text-foreground">{displayUserName(row.original)}</span>
            <span className="font-mono text-xs text-foreground-muted">{row.original.public_id}</span>
          </div>
        ),
      },
      {
        id: 'roles',
        header: t('ui.users.roles'),
        enableSorting: false,
        cell: ({ row }) => <RoleChips roles={row.original.roles ?? [row.original.role]} t={t} />,
      },
      {
        id: 'status',
        header: t('common.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="ui" status={row.original.status} />,
      },
      {
        id: 'last_seen_at',
        header: t('ui.users.lastSeen'),
        enableSorting: false,
        cell: ({ row }) => (
          <DateTimeText value={row.original.last_seen_at} fallback={t('common.none')} className="text-sm" />
        ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="secondary"
            nativeButton={false}
            render={<Link href={ADMIN_ROUTES.user(row.original.public_id)} />}
          >
            {t('common.details')}
          </Button>
        ),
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
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
