import Link from 'next/link';

import { Card, EmptyState } from '@scholarbot/ui';

import { AmountText } from '@/shared/components/amount-text';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import type { AdminOrder, IngestionRun } from '../types';
import { getTranslator } from '@/i18n/request';

export interface RecentActivityProps {
  orders: AdminOrder[];
  runs: IngestionRun[];
}

/** Two compact "latest N" blocks for the overview page. */
export async function RecentActivity({ orders, runs }: RecentActivityProps) {
  const t = await getTranslator();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title={t('overview.recentOrders')}
        footer={
          <Link href="/orders" className="text-sm font-medium text-blue-700 hover:underline">
            {t('overview.viewOrders')}
          </Link>
        }
      >
        {orders.length === 0 ? (
          <EmptyState title={t('overview.emptyOrders')} />
        ) : (
          <ul className="flex flex-col divide-y divide-slate-100">
            {orders.map((order) => (
              <li key={order.public_id} className="flex items-center justify-between gap-3 py-2">
                <Link
                  href={`/orders/${encodeURIComponent(order.public_id)}`}
                  className="min-w-0 text-sm text-blue-700 hover:underline"
                >
                  <code className="admin-break-anywhere text-xs">{order.public_id}</code>
                </Link>
                <span className="shrink-0 text-sm">
                  <AmountText amountMinor={order.amount_minor} currency={order.currency} />
                </span>
                <span className="shrink-0">
                  <StatusBadge area="orders" status={order.status} />
                </span>
                <span className="shrink-0 text-xs text-slate-500">
                  <DateTimeText value={order.created_at} dateOnly />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title={t('overview.recentRuns')}
        footer={
          <Link href="/ingestion" className="text-sm font-medium text-blue-700 hover:underline">
            {t('overview.viewRuns')}
          </Link>
        }
      >
        {runs.length === 0 ? (
          <EmptyState title={t('overview.emptyRuns')} />
        ) : (
          <ul className="flex flex-col divide-y divide-slate-100">
            {runs.map((run) => (
              <li key={run.public_id} className="flex items-center justify-between gap-3 py-2">
                <Link
                  href={`/ingestion/${encodeURIComponent(run.public_id)}`}
                  className="min-w-0 text-sm text-blue-700 hover:underline"
                >
                  <code className="admin-break-anywhere text-xs">{run.public_id}</code>
                </Link>
                <span className="min-w-0 truncate text-xs text-slate-500">{run.source}</span>
                <span className="shrink-0">
                  <StatusBadge area="ingestion" status={run.status} />
                </span>
                <span className="shrink-0 text-xs text-slate-500">
                  <DateTimeText value={run.started_at} dateOnly />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
