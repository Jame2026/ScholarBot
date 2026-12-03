'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/components/UrlDataTable';
import { DateTimeText } from '@/components/DateTimeText';
import { StatusBadge } from '@/components/StatusBadge';
import { useTranslate } from '@/components/LocaleProvider';
import { ActivateSubscriptionDialog } from '@/features/subscriptions/components/ActivateSubscriptionDialog';
import { CancelSubscriptionDialog } from '@/features/subscriptions/components/CancelSubscriptionDialog';
import { isCancelable, isManualActivatable, type AdminSubscription } from '@/features/subscriptions/types';

export interface SubscriptionsTableProps {
  subscriptions: AdminSubscription[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
  /** Support can read but not mutate billing; the actions column is hidden. */
  canManage: boolean;
}

/** Subscriptions list with manual activate/cancel actions. */
export function SubscriptionsTable({
  subscriptions,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
  canManage,
}: SubscriptionsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AdminSubscription, unknown>[]>(
    () => [
      {
        id: 'user_name',
        accessorFn: (row) => row.user_name,
        header: t('subscriptions.columns.user'),
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/users/${encodeURIComponent(row.original.user_id)}`}
            className="font-medium text-blue-700 hover:underline"
          >
            {row.original.user_name || row.original.user_id}
          </Link>
        ),
      },
      {
        id: 'plan_code',
        accessorFn: (row) => row.plan_code,
        header: t('subscriptions.columns.plan'),
        enableSorting: false,
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('subscriptions.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="subscriptions" status={row.original.status} />,
      },
      {
        id: 'started_at',
        accessorFn: (row) => row.started_at,
        header: t('subscriptions.columns.startedAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.started_at} dateOnly />,
      },
      {
        id: 'current_period_end',
        accessorFn: (row) => row.current_period_end,
        header: t('subscriptions.columns.periodEnd'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.current_period_end} />,
      },
      {
        id: 'cancel_at_period_end',
        accessorFn: (row) => String(row.cancel_at_period_end),
        header: t('subscriptions.columns.cancelAtPeriodEnd'),
        enableSorting: false,
        cell: ({ row }) => (row.original.cancel_at_period_end ? t('common.confirm') : t('common.none')),
      },
      {
        id: 'actions',
        header: t('common.actions'),
        enableSorting: false,
        cell: ({ row }) =>
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              {isManualActivatable(row.original) ? (
                <ActivateSubscriptionDialog
                  subscriptionId={row.original.public_id}
                  planCode={row.original.plan_code}
                />
              ) : null}
              {isCancelable(row.original) ? (
                <CancelSubscriptionDialog subscriptionId={row.original.public_id} />
              ) : null}
            </div>
          ) : (
            <span className="text-xs text-slate-400">{t('common.readOnlyRole')}</span>
          ),
      },
    ],
    [canManage, t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={subscriptions}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
