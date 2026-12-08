'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import type { AdminOrder } from '@scholarbot/api-client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { AmountText } from '@admin/shared/components/amount-text';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { UrlDataTable } from '@admin/shared/components/url-data-table';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';

export interface OrdersTableProps {
  orders: AdminOrder[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  emptyMessage: string;
  /** Order shown in the refund panel (`?order=`). */
  selectedId: string | null;
}

export function OrdersTable({
  orders,
  pageIndex,
  pageSize,
  pageCount,
  emptyMessage,
  selectedId,
}: OrdersTableProps) {
  const t = useTranslate();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectHref = useCallback(
    (orderId: string) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('order', orderId);
      return `${pathname}?${next.toString()}`;
    },
    [pathname, searchParams],
  );

  const columns = useMemo<ColumnDef<AdminOrder, unknown>[]>(
    () => [
      {
        id: 'order',
        header: t('ui.orders.order'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <Link
              href={ADMIN_ROUTES.order(row.original.order_public_id)}
              className="font-mono text-xs font-bold text-brand-600 hover:underline"
            >
              {row.original.order_public_id}
            </Link>
            <DateTimeText value={row.original.created_at} className="text-xs text-foreground-muted" />
          </div>
        ),
      },
      {
        id: 'amount',
        header: t('ui.orders.amount'),
        enableSorting: false,
        cell: ({ row }) => (
          <AmountText
            amountMinor={row.original.amount_minor}
            currency={row.original.currency}
            className="font-mono font-bold"
          />
        ),
      },
      {
        id: 'status',
        header: t('common.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="ui" status={row.original.status} />,
      },
      {
        id: 'select',
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        enableSorting: false,
        cell: ({ row }) =>
          row.original.status === 'paid' ? (
            row.original.order_public_id === selectedId ? (
              <span className="text-xs font-semibold text-brand-600">{t('ui.orders.selected')}</span>
            ) : (
              <Link
                href={selectHref(row.original.order_public_id)}
                scroll={false}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                {t('ui.orders.refundPanel')}
              </Link>
            )
          ) : null,
      },
    ],
    [t, selectedId, selectHref],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={orders}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={[]}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.order_public_id}
    />
  );
}
