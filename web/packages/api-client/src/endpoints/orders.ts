/**
 * Student checkout: start an order, poll its status, cancel it.
 */
import type { ApiTransport } from '../core/fetcher'
import { createIdempotencyKey } from '../core/idempotency'
import type { Id, IsoDateTime } from '../core/wire'

export type OrderStatus = 'created' | 'awaiting_payment' | 'paid' | 'failed' | 'expired' | 'refunded'
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

/** Result of starting a checkout: the KHQR payload or a hosted payment URL. */
export interface Checkout {
  order_public_id: Id
  status: OrderStatus
  currency: 'USD' | 'KHR'
  amount_minor: number
  expires_at: IsoDateTime
  provider: string
  payment_url?: string
  qr_payload?: string
  method?: string
}

/** Polling payload. `status` is authoritative: paid only when the backend says so. */
export interface Order {
  order_public_id: Id
  status: OrderStatus
  currency: 'USD' | 'KHR'
  amount_minor: number
  expires_at: IsoDateTime
  paid_at?: IsoDateTime
  provider?: string
  provider_ref?: string
}

/** The client never sends an amount: the backend prices the order. */
export interface CreateOrderInput {
  plan_price_id: number
  provider?: string
  method?: string
  return_url?: string
}

export function createOrderIdempotencyKey(input: Pick<CreateOrderInput, 'plan_price_id'>): string {
  return createIdempotencyKey(`order-${input.plan_price_id}`)
}

export interface OrdersEndpoints {
  create: (input: CreateOrderInput) => Promise<Checkout>
  get: (publicId: Id) => Promise<Order>
  cancel: (publicId: Id) => Promise<void>
}

export function createOrdersEndpoints(http: ApiTransport): OrdersEndpoints {
  const path = (id: Id) => `/orders/${encodeURIComponent(id)}`
  return {
    create: (input) =>
      http.post<Checkout>('/orders', input, {
        // Retryable mutation: the backend dedupes on this key (CONVENTIONS.md §5).
        idempotencyKey: createOrderIdempotencyKey(input),
      }),
    get: (publicId) => http.get<Order>(path(publicId)),
    cancel: async (publicId) => {
      await http.request<void>('DELETE', path(publicId))
    },
  }
}
