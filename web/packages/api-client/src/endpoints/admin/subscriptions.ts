/**
 * Admin: subscriptions (manual activation and cancellation).
 *
 * Manual activation requires a reason; the backend writes an `audit_logs` row for
 * every sensitive action (FRONTEND_ARCHITECTURE.md §9.4).
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import type { SubscriptionStatus } from '../billing'
import { adminQuery, type AdminListParams } from './params'

/** An admin-visible subscription row. */
export interface AdminSubscription {
  public_id: Id
  user_id: Id
  user_name: string
  plan_id: Id
  plan_code: string
  status: SubscriptionStatus
  started_at: IsoDateTime
  current_period_end: IsoDateTime
  cancel_at_period_end: boolean
  created_at: IsoDateTime
}

/** Manual activation input (requires a reason for the audit log). */
export interface AdminSubscriptionActivateInput {
  plan_id: Id
  reason: string
}

/** Admin subscriptions namespace. */
export interface AdminSubscriptionsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminSubscription>>
  get: (id: Id) => Promise<AdminSubscription>
  activate: (id: Id, input: AdminSubscriptionActivateInput) => Promise<AdminSubscription>
  cancel: (id: Id, input: { reason: string }) => Promise<AdminSubscription>
}

/** Build the admin subscriptions endpoints on top of the shared transport. */
export function createAdminSubscriptionsEndpoints(http: ApiTransport): AdminSubscriptionsEndpoints {
  return {
    list: (params) =>
      http.getList<AdminSubscription>('/admin/subscriptions', { query: adminQuery(params) }),
    get: (id) => http.get<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}`),
    activate: (id, input) =>
      http.post<AdminSubscription>(
        `/admin/subscriptions/${encodeURIComponent(id)}/activate`,
        input,
      ),
    cancel: (id, input) =>
      http.post<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}/cancel`, input),
  }
}
