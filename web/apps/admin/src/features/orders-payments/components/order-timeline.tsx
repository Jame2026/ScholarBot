import type { AdminOrderDetail } from '@scholarbot/api-client';

import { Card } from '@scholarbot/ui';

import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { buildOrderTimeline } from '../types';
import { getTranslator } from '@/i18n/request';
import { toneForStatus } from '@/shared/lib/status';

export interface OrderTimelineProps {
  order: AdminOrderDetail;
}

/**
 * Status timeline reconstructed from recorded facts (created/paid timestamps,
 * payment rows, refund rows). Ordered chronologically; events without a known
 * timestamp are rendered last rather than invented.
 */
export async function OrderTimeline({ order }: OrderTimelineProps) {
  const t = await getTranslator();
  const events = buildOrderTimeline(order, order.payments, order.refunds)
    .slice()
    .sort((a, b) => {
      if (!a.at) return 1;
      if (!b.at) return -1;
      return a.at.localeCompare(b.at);
    });

  return (
    <Card title={t('orders.detail.statusTimeline')}>
      <ol className="flex flex-col gap-3">
        {events.map((event) => {
          const tone = toneForStatus(event.status);
          return (
            <li key={event.key} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                data-tone={tone}
                className={[
                  'mt-1.5 size-2.5 shrink-0 rounded-full',
                  tone === 'success'
                    ? 'bg-emerald-500'
                    : tone === 'danger'
                      ? 'bg-red-500'
                      : tone === 'warning'
                        ? 'bg-amber-500'
                        : tone === 'info'
                          ? 'bg-sky-500'
                          : 'bg-slate-400',
                ].join(' ')}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{t(event.labelKey)}</p>
                <p className="text-xs text-slate-500">
                  {event.at ? <DateTimeText value={event.at} /> : t('common.unknown')}
                </p>
              </div>
              <span className="ml-auto shrink-0">
                <StatusBadge area="orders" status={event.status} />
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
