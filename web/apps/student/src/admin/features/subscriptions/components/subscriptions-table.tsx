'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { AdminSubscription } from '@scholarbot/api-client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';
import { isCancelable, isManualActivatable } from '../types';
import { ActivateSubscriptionDialog } from './activate-subscription-dialog';
import { CancelSubscriptionDialog } from './cancel-subscription-dialog';

export interface SubscriptionsTableProps {
  subscriptions: AdminSubscription[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
  canManage: boolean;
}

export function SubscriptionsTable({
  subscriptions,
  pageIndex,
  pageSize,
  pageCount,
  emptyMessage,
  canManage,
}: SubscriptionsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AdminSubscription, unknown>[]>(
    () => [
      {
        id: 'subscription',
        header: t('ui.subscriptions.subscription'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col">
            <code className="font-mono text-xs font-bold text-brand-600">{row.original.public_id}</code>
            <span className="text-xs text-foreground-muted">
              {t('ui.subscriptions.plan')} #{row.original.plan_id}
            </span>
          </div>
        ),
      },
      {
        id: 'status',
        header: t('common.status'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge area="ui" status={row.original.status} />
            {row.original.cancel_at_period_end ? (
              <span className="text-xs text-warning-600">{t('ui.subscriptions.cancelsAtEnd')}</span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'period',
        header: t('ui.subscriptions.period'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col text-xs">
            <DateTimeText value={row.original.current_period_start} dateOnly />
            <DateTimeText value={row.original.current_period_end} dateOnly className="text-foreground-muted" />
          </span>
        ),
      },
      {
        id: 'grace',
        header: t('ui.subscriptions.graceUntil'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.grace_until} fallback="—" className="text-xs" />,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        enableSorting: false,
        cell: ({ row }) =>
          canManage ? (
            <div className="flex flex-wrap gap-2">
              {isManualActivatable(row.original) ? (
                <ActivateSubscriptionDialog subscriptionId={row.original.public_id} />
              ) : null}
              {isCancelable(row.original) ? (
                <CancelSubscriptionDialog subscriptionId={row.original.public_id} />
              ) : null}
            </div>
          ) : null,
      },
    ],
    [t, canManage],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={subscriptions}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
