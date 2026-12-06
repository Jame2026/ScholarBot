import type { Checkout, Order } from '@scholarbot/api-client'

/** Where the student is in the payment flow; only the backend decides "paid". */
export type CheckoutPhase = 'awaiting_payment' | 'paid' | 'failed' | 'expired' | 'refunded' | 'error'

export interface CheckoutState {
  readonly phase: CheckoutPhase
  readonly status: Order['status'] | null
  readonly messageKey: string | null
  readonly attempts: number
}

export const INITIAL_CHECKOUT_STATE: CheckoutState = {
  phase: 'awaiting_payment',
  status: null,
  messageKey: 'checkout.status.pending',
  attempts: 0,
}

export const TERMINAL_ORDER_STATUSES: readonly Order['status'][] = [
  'paid',
  'failed',
  'expired',
  'refunded',
]

export function isTerminalStatus(status: Order['status']): boolean {
  return TERMINAL_ORDER_STATUSES.includes(status)
}

export function phaseForStatus(status: Order['status']): CheckoutPhase {
  switch (status) {
    case 'paid':
    case 'failed':
    case 'expired':
    case 'refunded':
      return status
    default:
      return 'awaiting_payment'
  }
}

export const CHECKOUT_POLL_INTERVAL_MS = 3_000

/** The order fields a checkout screen renders; the QR exists only right after creation. */
export interface OrderSnapshot {
  readonly order_public_id: string
  readonly status: Order['status']
  readonly currency: Order['currency']
  readonly amount_minor: number
  readonly expires_at: string
  readonly provider: string | null
  readonly qr_payload: string | null
  readonly payment_url: string | null
}

export function toOrderSnapshot(order: Order | Checkout): OrderSnapshot {
  return {
    order_public_id: order.order_public_id,
    status: order.status,
    currency: order.currency,
    amount_minor: order.amount_minor,
    expires_at: order.expires_at,
    provider: order.provider ?? null,
    qr_payload: 'qr_payload' in order ? (order.qr_payload ?? null) : null,
    payment_url: 'payment_url' in order ? (order.payment_url ?? null) : null,
  }
}
