import { describe, expect, it } from 'vitest'

import type { CheckoutState, OrderSnapshot } from '../types'
import { INITIAL_CHECKOUT_STATE } from '../types'
import { checkoutPollReducer, isTerminalPhase } from './checkout-poll-reducer'

/**
 * The polling reducer is the only place that turns backend order status into
 * "payment received", so every transition is asserted here.
 */
function order(status: OrderSnapshot['status']): OrderSnapshot {
  return {
    public_id: 'order_1',
    status,
    currency: 'USD',
    amount_minor: 500,
    payment_url: 'https://gateway.example/pay/1',
    qr_string: '000201010212',
    expires_at: '2026-01-01T00:15:00Z',
    paid_at: status === 'paid' ? '2026-01-01T00:05:00Z' : null,
  }
}

describe('checkoutPollReducer', () => {
  it('starts awaiting payment and counts polls', () => {
    const once = checkoutPollReducer(INITIAL_CHECKOUT_STATE, {
      type: 'order',
      order: order('pending'),
    })
    const twice = checkoutPollReducer(once, { type: 'order', order: order('pending') })

    expect(twice.phase).toBe('awaiting_payment')
    expect(twice.status).toBe('pending')
    expect(twice.attempts).toBe(2)
  })

  it('moves to paid only when the backend reports paid', () => {
    const state = checkoutPollReducer(INITIAL_CHECKOUT_STATE, {
      type: 'order',
      order: order('paid'),
    })

    expect(state.phase).toBe('paid')
    expect(state.status).toBe('paid')
    expect(state.messageKey).toBe('checkout.status.paid')
  })

  it('maps failed, expired and refunded statuses to their phases', () => {
    expect(
      checkoutPollReducer(INITIAL_CHECKOUT_STATE, { type: 'order', order: order('failed') }).phase,
    ).toBe('failed')
    expect(
      checkoutPollReducer(INITIAL_CHECKOUT_STATE, { type: 'order', order: order('expired') }).phase,
    ).toBe('expired')
    expect(
      checkoutPollReducer(INITIAL_CHECKOUT_STATE, { type: 'order', order: order('refunded') }).phase,
    ).toBe('refunded')
  })

  it('keeps a terminal phase sticky against late polls', () => {
    const paid: CheckoutState = checkoutPollReducer(INITIAL_CHECKOUT_STATE, {
      type: 'order',
      order: order('paid'),
    })

    expect(checkoutPollReducer(paid, { type: 'order', order: order('pending') })).toBe(paid)
    expect(checkoutPollReducer(paid, { type: 'order', order: order('failed') })).toBe(paid)
    expect(
      checkoutPollReducer(paid, { type: 'error', messageKey: 'errors.network' }),
    ).toBe(paid)
  })

  it('records a non-terminal error without claiming payment', () => {
    const state = checkoutPollReducer(INITIAL_CHECKOUT_STATE, {
      type: 'error',
      messageKey: 'errors.network',
    })

    expect(state.phase).toBe('error')
    expect(state.status).toBeNull()
    expect(state.messageKey).toBe('errors.network')
  })

  it('recovers from an error when a later poll succeeds', () => {
    const errored = checkoutPollReducer(INITIAL_CHECKOUT_STATE, {
      type: 'error',
      messageKey: 'errors.network',
    })
    const recovered = checkoutPollReducer(errored, { type: 'order', order: order('pending') })

    expect(recovered.phase).toBe('awaiting_payment')
    expect(recovered.messageKey).toBe('checkout.status.pending')
  })

  it('resets to the initial state', () => {
    const paid = checkoutPollReducer(INITIAL_CHECKOUT_STATE, {
      type: 'order',
      order: order('paid'),
    })

    expect(checkoutPollReducer(paid, { type: 'reset' })).toEqual(INITIAL_CHECKOUT_STATE)
  })

  it('knows which phases are terminal', () => {
    expect(isTerminalPhase('paid')).toBe(true)
    expect(isTerminalPhase('failed')).toBe(true)
    expect(isTerminalPhase('error')).toBe(false)
    expect(isTerminalPhase('awaiting_payment')).toBe(false)
  })
})
