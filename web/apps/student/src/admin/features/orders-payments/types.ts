import type {
  AdminOrder,
  AdminOrderDetail,
  AdminOrderStatus,
  AdminPayment,
  Refund,
} from '@scholarbot/api-client';

import { ORDER_STATUSES } from '@admin/shared/lib/filters';

export type { AdminOrder, AdminOrderDetail, AdminPayment, Refund };

export const ORDER_STATUS_OPTIONS = ORDER_STATUSES.map((value) => ({
  value,
  labelKey: `ui.status.${value === 'awaiting_payment' ? 'awaitingPayment' : value}`,
}));

interface RefundTrail {
  status: AdminOrderStatus;
  amount_minor: number;
  refunds: ReadonlyArray<Pick<Refund, 'amount_minor' | 'status'>>;
}

/** Order total minus refunds that did not fail, floored at zero (minor units). */
export function refundableMinor(order: Pick<RefundTrail, 'amount_minor' | 'refunds'>): number {
  const refunded = order.refunds
    .filter((refund) => refund.status !== 'failed')
    .reduce((total, refund) => total + refund.amount_minor, 0);
  return Math.max(0, order.amount_minor - refunded);
}

export function isRefundable(order: RefundTrail): boolean {
  return order.status === 'paid' && refundableMinor(order) > 0;
}
