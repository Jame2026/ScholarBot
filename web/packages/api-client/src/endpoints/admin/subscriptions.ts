/**
 * Admin: subscriptions (manual activation and cancellation, each with a reason).
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

export type AdminSubscriptionStatus = 'pending' | 'active' | 'past_due' | 'canceled' | 'expired'

export interface AdminSubscription {
  public_id: Id
  plan_id: Id
  plan_price_id: Id
  status: AdminSubscriptionStatus
  current_period_start: IsoDateTime | null
  current_period_end: IsoDateTime | null
  cancel_at_period_end: boolean
  grace_until: IsoDateTime | null
}

export interface AdminSubscriptionActionInput {
  reason: string
}

export interface AdminSubscriptionsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminSubscription>>
  activate: (id: Id, input: AdminSubscriptionActionInput) => Promise<AdminSubscription>
  cancel: (id: Id, input: AdminSubscriptionActionInput) => Promise<AdminSubscription>
}

export function createAdminSubscriptionsEndpoints(http: ApiTransport): AdminSubscriptionsEndpoints {
  return {
    list: (params) =>
      http.getList<AdminSubscription>('/subscriptions', { query: adminQuery(params) }),
    activate: (id, input) =>
      http.post<AdminSubscription>(`/subscriptions/${encodeURIComponent(id)}/activate`, input),
    cancel: (id, input) =>
      http.post<AdminSubscription>(`/subscriptions/${encodeURIComponent(id)}/cancel`, input),
  }
}
