/**
 * Checkout orders.
 *
 * Success is **only** what the backend reports: the checkout screen polls
 * `GET /orders/{id}` until `paid`/`failed`/`expired` and never trusts a return
 * URL (FRONTEND_ARCHITECTURE.md §9.3).
 */

import type { ApiTransport } from '../core/fetcher'
import { createIdempotencyKey } from '../core/idempotency'
import type { Id, IntegerString, IsoDateTime } from '../core/wire'
import type { Subscription } from './billing'

/** Order lifecycle status. */
export type OrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded'

/** Payment lifecycle status. */
export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded'

/** A checkout order. Poll `status` — success is only what the backend reports. */
export interface Order {
  public_id: Id
  plan_id: Id
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  status: OrderStatus
  payment_url: string | null
  qr_string: string | null
  expires_at: IsoDateTime
  created_at: IsoDateTime
  paid_at: IsoDateTime | null
}

/** Input for creating a checkout order. */
export interface CreateOrderInput {
  plan_id: Id
  plan_price_id?: Id
  currency?: 'USD' | 'KHR'
}

/**
 * Build an idempotency key for one logical purchase.
 *
 * The plan and currency are part of the key so two different purchases can never
 * collide, and a retry of the same purchase replays to the original order
 * (CONVENTIONS.md §5).
 */
export function createOrderIdempotencyKey(
  input: Pick<CreateOrderInput, 'plan_id' | 'currency'>,
): string {
  return createIdempotencyKey(`order-${input.plan_id}-${input.currency ?? 'default'}`)
}

/** Orders namespace. */
export interface OrdersEndpoints {
  /** Create a checkout order (idempotent — safe to retry). */
  create: (input: CreateOrderInput) => Promise<Order>
  /** Read one order; the checkout screen polls this for status. */
  get: (publicId: Id) => Promise<Order>
  /**
   * Abandon the subscription a checkout started.
   *
   * The published contract has no per-order cancel route; cancelling a pending
   * purchase means cancelling the renewal it belongs to
   * (`POST /subscriptions/cancel`, the same route as
   * {@link import('./billing').SubscriptionsEndpoints.cancel}).
   */
  cancel: () => Promise<Subscription>
}

/** Build the orders endpoints on top of the shared transport. */
export function createOrdersEndpoints(http: ApiTransport): OrdersEndpoints {
  return {
    create: (input) =>
      http.post<Order>('/orders', input, {
        // Retryable mutation: the backend dedupes on this key (CONVENTIONS.md §5).
        idempotencyKey: createOrderIdempotencyKey(input),
      }),
    get: (publicId) => http.get<Order>(`/orders/${encodeURIComponent(publicId)}`),
    cancel: () => http.post<Subscription>('/subscriptions/cancel'),
  }
}
