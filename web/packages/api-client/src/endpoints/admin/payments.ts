/**
 * Admin: payments.
 *
 * Payment rows are read-only: money only moves through the payment gateway and
 * the backend's webhook handler (ARCHITECTURE.md §8). The dashboard lists them
 * for reconciliation.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IntegerString, IsoDateTime, Paginated } from '../../core/wire'
import type { PaymentStatus } from '../orders'
import { adminQuery, type AdminListParams } from './params'

/** An admin-visible payment row. */
export interface AdminPayment {
  public_id: Id
  order_id: Id
  provider: string
  provider_ref: string
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  status: PaymentStatus
  created_at: IsoDateTime
}

/** Admin payments namespace. */
export interface AdminPaymentsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminPayment>>
}

/** Build the admin payments endpoints on top of the shared transport. */
export function createAdminPaymentsEndpoints(http: ApiTransport): AdminPaymentsEndpoints {
  return {
    list: (params) => http.getList<AdminPayment>('/admin/payments', { query: adminQuery(params) }),
  }
}
