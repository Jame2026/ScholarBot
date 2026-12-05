'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/shared/components/url-data-table';
import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { useTranslate } from '@/i18n/locale-provider';
import type { AdminOrder } from '../types';

export interface OrdersTableProps {
  orders: AdminOrder[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

/** Orders list. Amounts come from `amount_minor` + `currency`, never a float. */
export function OrdersTable({
  orders,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: OrdersTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AdminOrder, unknown>[]>(
    () => [
      {
        id: 'public_id',
        accessorFn: (row) => row.public_id,
        header: t('orders.columns.publicId'),
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/orders/${encodeURIComponent(row.original.public_id)}`}
            className="font-medium text-blue-700 hover:underline"
          >
            <code className="admin-break-anywhere text-xs">{row.original.public_id}</code>
          </Link>
        ),
      },
      {
        id: 'user_name',
        accessorFn: (row) => row.user_name,
        header: t('orders.columns.user'),
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/users/${encodeURIComponent(row.original.user_id)}`}
            className="hover:underline"
          >
            {row.original.user_name || row.original.user_id}
          </Link>
        ),
      },
      {
        id: 'plan_code',
        accessorFn: (row) => row.plan_code,
        header: t('orders.columns.plan'),
        enableSorting: false,
      },
      {
        id: 'amount_minor',
        accessorFn: (row) => row.amount_minor,
        header: t('orders.columns.amount'),
        enableSorting: true,
        cell: ({ row }) => (
          <AmountText amountMinor={row.original.amount_minor} currency={row.original.currency} />
        ),
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('orders.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="orders" status={row.original.status} />,
      },
      {
        id: 'created_at',
        accessorFn: (row) => row.created_at,
        header: t('orders.columns.createdAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} />,
      },
      {
        id: 'paid_at',
        accessorFn: (row) => row.paid_at ?? '',
        header: t('orders.columns.paidAt'),
        enableSorting: true,
        cell: ({ row }) => <DateTimeText value={row.original.paid_at} fallback={t('common.none')} />,
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={orders}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
