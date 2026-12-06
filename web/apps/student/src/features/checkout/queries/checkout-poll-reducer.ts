import {
  INITIAL_CHECKOUT_STATE,
  phaseForStatus,
  type CheckoutPhase,
  type CheckoutState,
  type OrderSnapshot,
} from '../types'

/**
 * Checkout polling reducer.
 *
 * Pure and exhaustively unit tested because it decides when the UI claims
 * "payment received". Two invariants matter:
 *
 * 1. a terminal phase (`paid`/`failed`/`expired`/`refunded`) is sticky — a late
 *    duplicate or out-of-order poll can never move the UI backwards;
 * 2. only a backend status of `paid` produces the `paid` phase. No client event
 *    can fake it.
 */
export type CheckoutPollEvent =
  | { readonly type: 'order'; readonly order: OrderSnapshot }
  | { readonly type: 'error'; readonly messageKey: string }
  | { readonly type: 'reset' }

const TERMINAL_PHASES: readonly CheckoutPhase[] = ['paid', 'failed', 'expired', 'refunded']

/** True when a phase stops further transitions. */
export function isTerminalPhase(phase: CheckoutPhase): boolean {
  return TERMINAL_PHASES.includes(phase)
}

export function checkoutPollReducer(
  state: CheckoutState,
  event: CheckoutPollEvent,
): CheckoutState {
  switch (event.type) {
    case 'reset':
      return INITIAL_CHECKOUT_STATE

    case 'error': {
      if (isTerminalPhase(state.phase)) {
        return state
      }

      return {
        ...state,
        phase: 'error',
        messageKey: event.messageKey,
      }
    }

    case 'order': {
      // Terminal states are final for the polling UI.
      if (isTerminalPhase(state.phase)) {
        return state
      }

      const phase = phaseForStatus(event.order.status)

      return {
        phase,
        status: event.order.status,
        messageKey: phase === 'awaiting_payment' ? 'checkout.status.pending' : `checkout.status.${phase}`,
        attempts: state.attempts + 1,
      }
    }

    default:
      return state
  }
}
