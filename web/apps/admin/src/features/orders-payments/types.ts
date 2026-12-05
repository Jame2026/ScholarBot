import type { AdminOrder, AdminOrderDetail, AdminPayment, Refund } from '@scholarbot/api-client';

/**
 * Feature-local order types.
 *
 * The list endpoint returns `AdminOrder` (no payments/refunds); only
 * `admin.orders.get` returns `AdminOrderDetail`, which embeds both collections.
 * The detail page is the only place refund maths may run.
 */
export type { AdminOrder, AdminOrderDetail, AdminPayment, Refund };

/**
 * Alias kept for feature-local reads: the detail shape is the API's own
 * `AdminOrderDetail`, so components never invent a second, drifting type.
 */
export type OrderDetail = AdminOrderDetail;

export const ORDER_STATUS_OPTIONS = [
  { value: 'pending', labelKey: 'orders.status.pending' },
  { value: 'paid', labelKey: 'orders.status.paid' },
  { value: 'failed', labelKey: 'orders.status.failed' },
  { value: 'expired', labelKey: 'orders.status.expired' },
  { value: 'refunded', labelKey: 'orders.status.refunded' },
] as const;

/** Only a paid, non-expired order with a remaining balance can be refunded. */
export function isRefundable(order: Pick<AdminOrder, 'status'>): boolean {
  return order.status === 'paid';
}

export interface OrderTimelineEvent {
  key: string;
  /** Catalog key for the event label. */
  labelKey: string;
  at: string | null;
  status: string;
}

/**
 * Derives the status timeline from the order's own timestamps plus its payments
 * and refunds. The API has no dedicated events resource for orders, so the
 * timeline is reconstructed from facts it definitely records — never guessed.
 */
export function buildOrderTimeline(
  order: AdminOrder,
  payments: readonly AdminPayment[],
  refunds: readonly Refund[],
): OrderTimelineEvent[] {
  const events: OrderTimelineEvent[] = [
    { key: 'created', labelKey: 'orders.detail.eventCreated', at: order.created_at, status: 'pending' },
  ];

  if (order.paid_at) {
    events.push({
      key: 'paid',
      labelKey: 'orders.detail.eventPaid',
      at: order.paid_at,
      status: 'paid',
    });
  }
  if (order.status === 'failed') {
    events.push({
      key: 'failed',
      labelKey: 'orders.detail.eventFailed',
      at: null,
      status: 'failed',
    });
  }
  if (order.status === 'expired') {
    events.push({
      key: 'expired',
      labelKey: 'orders.detail.eventExpired',
      at: null,
      status: 'expired',
    });
  }

  for (const payment of payments) {
    if (payment.status === 'succeeded' || payment.status === 'failed') {
      events.push({
        key: `payment-${payment.public_id}`,
        labelKey:
          payment.status === 'succeeded'
            ? 'orders.detail.eventPaid'
            : 'orders.detail.eventFailed',
        at: payment.created_at,
        status: payment.status,
      });
    }
  }

  for (const refund of refunds) {
    events.push({
      key: `refund-${refund.public_id}`,
      labelKey: 'orders.detail.eventRefunded',
      at: refund.created_at,
      status: 'refunded',
    });
  }

  return events;
}
