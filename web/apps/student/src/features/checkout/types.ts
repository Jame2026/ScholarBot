import type { Order } from '@scholarbot/api-client'

/**
 * Checkout phases.
 *
 * Success is only ever the backend's word: `paid` appears here because
 * `GET /orders/{id}` reported it, never because a redirect or return URL looked
 * successful (FRONTEND_ARCHITECTURE.md §9.3).
 */
export type CheckoutPhase =
  | 'awaiting_payment'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'refunded'
  | 'error'

/** Pollable lifecycle state for one order. */
export interface CheckoutState {
  readonly phase: CheckoutPhase
  /** Backend order status driving the phase. */
  readonly status: Order['status'] | null
  /** i18n key describing the current phase (rendered by the component). */
  readonly messageKey: string | null
  /** Number of polling attempts, used to soften the "still waiting" copy. */
  readonly attempts: number
}

export const INITIAL_CHECKOUT_STATE: CheckoutState = {
  phase: 'awaiting_payment',
  status: null,
  messageKey: 'checkout.status.pending',
  attempts: 0,
}

/** Statuses after which polling must stop. */
export const TERMINAL_ORDER_STATUSES: readonly Order['status'][] = [
  'paid',
  'failed',
  'expired',
  'refunded',
]

/** True when the order reached a state that needs no more polling. */
export function isTerminalStatus(status: Order['status']): boolean {
  return TERMINAL_ORDER_STATUSES.includes(status)
}

/** Phase implied by a backend order status. */
export function phaseForStatus(status: Order['status']): CheckoutPhase {
  switch (status) {
    case 'paid':
      return 'paid'
    case 'failed':
      return 'failed'
    case 'expired':
      return 'expired'
    case 'refunded':
      return 'refunded'
    case 'pending':
    default:
      return 'awaiting_payment'
  }
}

/** Milliseconds between order polls; slow enough for cheap gateway polling. */
export const CHECKOUT_POLL_INTERVAL_MS = 3_000

/** Give up polling after roughly two minutes and offer a manual refresh. */
export const CHECKOUT_POLL_TIMEOUT_MS = 120_000

/** Serializable order snapshot returned by the status Server Action. */
export interface OrderSnapshot {
  readonly public_id: string
  readonly status: Order['status']
  readonly currency: Order['currency']
  readonly amount_minor: string | number
  readonly payment_url: string | null
  readonly qr_string: string | null
  readonly expires_at: string
  readonly paid_at: string | null
}

/** Narrows a full `Order` to what the client needs. */
export function toOrderSnapshot(order: Order): OrderSnapshot {
  return {
    public_id: order.public_id,
    status: order.status,
    currency: order.currency,
    amount_minor: order.amount_minor,
    payment_url: order.payment_url,
    qr_string: order.qr_string,
    expires_at: order.expires_at,
    paid_at: order.paid_at,
  }
}
