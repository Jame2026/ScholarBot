import type { AdminSubscription } from '@scholarbot/api-client';

import { SUBSCRIPTION_STATUSES } from '@admin/shared/lib/filters';

export type { AdminSubscription };

export const SUBSCRIPTION_STATUS_OPTIONS = SUBSCRIPTION_STATUSES.map((value) => ({
  value,
  labelKey: `ui.status.${value === 'past_due' ? 'pastDue' : value}`,
}));

export function isCancelable(subscription: Pick<AdminSubscription, 'status'>): boolean {
  return subscription.status === 'active' || subscription.status === 'past_due';
}

export function isManualActivatable(subscription: Pick<AdminSubscription, 'status'>): boolean {
  return subscription.status !== 'active';
}
