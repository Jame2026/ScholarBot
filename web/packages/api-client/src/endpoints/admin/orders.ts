/**
 * Admin: orders and refunds.
 *
 * A refund is a sensitive, money-moving action: the confirm dialog collects a
 * reason and the backend writes the audit log and calls the gateway.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IntegerString, IsoDateTime, Paginated } from '../../core/wire'
import type { OrderStatus } from '../orders'
import { adminQuery, type AdminListParams } from './params'
import type { AdminPayment } from './payments'

/** An admin-visible order row. */
export interface AdminOrder {
  public_id: Id
  user_id: Id
  user_name: string
  plan_id: Id
  plan_code: string
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  status: OrderStatus
  created_at: IsoDateTime
  paid_at: IsoDateTime | null
}

/** Refund input; an omitted amount refunds the full order. */
export interface RefundInput {
  amount_minor?: IntegerString
  reason: string
}

/** A recorded refund. */
export interface Refund {
  public_id: Id
  order_id: Id
  amount_minor: IntegerString
  currency: 'USD' | 'KHR'
  reason: string
  status: 'pending' | 'succeeded' | 'failed'
  created_at: IsoDateTime
}

/**
 * `GET /admin/v1/orders/{id}` — the order plus its payments and refunds.
 *
 * The detail page needs the full money trail (status timeline, provider
 * references, refunds), and refunds are not exposed by any list endpoint.
 */
export interface AdminOrderDetail extends AdminOrder {
  payments: AdminPayment[]
  refunds: Refund[]
}

/** Admin orders namespace. */
export interface AdminOrdersEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminOrder>>
  get: (id: Id) => Promise<AdminOrderDetail>
  refund: (id: Id, input: RefundInput) => Promise<Refund>
}

/** Build the admin orders endpoints on top of the shared transport. */
export function createAdminOrdersEndpoints(http: ApiTransport): AdminOrdersEndpoints {
  return {
    list: (params) => http.getList<AdminOrder>('/admin/orders', { query: adminQuery(params) }),
    get: (id) => http.get<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(id)}`),
    refund: (id, input) =>
      http.post<Refund>(`/admin/orders/${encodeURIComponent(id)}/refund`, input),
  }
}
