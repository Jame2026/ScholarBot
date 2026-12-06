/**
 * Admin: orders, their payment attempts, and refunds.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

export type AdminOrderStatus =
  | 'created'
  | 'awaiting_payment'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'refunded'

/** One row of the order list. */
export interface AdminOrder {
  order_public_id: Id
  status: AdminOrderStatus
  currency: 'USD' | 'KHR'
  amount_minor: number
  expires_at: IsoDateTime
  created_at: IsoDateTime
}

/** One gateway attempt. */
export interface AdminPayment {
  id: Id
  provider: string
  provider_ref: string
  method?: string | null
  currency: 'USD' | 'KHR'
  amount_minor: number
  status: 'pending' | 'paid' | 'failed' | 'refunded'
  paid_at?: IsoDateTime | null
}

export interface Refund {
  id: Id
  amount_minor: number
  reason: string
  status: string
  provider_ref?: string | null
  created_at: IsoDateTime
}

/** `GET /orders/{id}`: the order with its money trail. */
export interface AdminOrderDetail extends AdminOrder {
  user_public_id: Id
  payments: AdminPayment[]
  refunds: Refund[]
}

/** Refund input: amount in minor units and the audit reason. */
export interface RefundInput {
  amount_minor: number
  reason: string
}

export interface AdminOrdersEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminOrder>>
  get: (id: Id) => Promise<AdminOrderDetail>
  refund: (id: Id, input: RefundInput) => Promise<Refund>
}

export function createAdminOrdersEndpoints(http: ApiTransport): AdminOrdersEndpoints {
  return {
    list: (params) => http.getList<AdminOrder>('/orders', { query: adminQuery(params) }),
    get: (id) => http.get<AdminOrderDetail>(`/orders/${encodeURIComponent(id)}`),
    refund: (id, input) => http.post<Refund>(`/orders/${encodeURIComponent(id)}/refund`, input),
  }
}
