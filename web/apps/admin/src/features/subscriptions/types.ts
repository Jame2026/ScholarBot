import type { AdminSubscription } from '@scholarbot/api-client';

/** Feature-local types for subscription administration. */
export type { AdminSubscription };

/** Status literals exactly as the API returns them. */
export const SUBSCRIPTION_STATUS_OPTIONS = [
  { value: 'active', labelKey: 'subscriptions.status.active' },
  { value: 'grace', labelKey: 'subscriptions.status.grace' },
  { value: 'expired', labelKey: 'subscriptions.status.expired' },
  { value: 'cancelled', labelKey: 'subscriptions.status.cancelled' },
] as const;

/** A subscription is cancelable while it is still granting access. */
export function isCancelable(subscription: Pick<AdminSubscription, 'status'>): boolean {
  return subscription.status === 'active' || subscription.status === 'grace';
}

/** An already-active subscription cannot be activated again. */
export function isManualActivatable(subscription: Pick<AdminSubscription, 'status'>): boolean {
  return subscription.status !== 'active';
}
