'use client'

import { useEffect, useReducer } from 'react'

import { useQuery } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'

import type { Locale } from '@scholarbot/i18n'
import { Button, Spinner } from '@scholarbot/ui'
import { formatDateTime } from '@scholarbot/utils'

import { LinkButton } from '@/shared/components/link-button'

import { getOrderStatusAction } from '../actions/get-order-status-action'
import { retryPaymentAction } from '../actions/retry-payment-action'
import { CheckoutStateCard } from './checkout-state-card'
import { OrderSummary } from './order-summary'
import { PaymentInstructions } from './payment-instructions'
import { checkoutKeys } from '../queries/keys'
import { checkoutPollReducer, isTerminalPhase } from '../queries/checkout-poll-reducer'
import {
  CHECKOUT_POLL_INTERVAL_MS,
  INITIAL_CHECKOUT_STATE,
  isTerminalStatus,
  type OrderSnapshot,
} from '../types'

export interface Props {
  readonly locale: Locale
  readonly initialOrder: OrderSnapshot
  readonly planId: string
}

/**
 * Checkout screen.
 *
 * Polls `GET /orders/{id}` (through a Server Action so the httpOnly session
 * travels with it) until the backend reports a terminal status. The reducer owns
 * the transitions, which is why "paid" cannot be reached from a URL or a client
 * guess. Expiry, retry and "I already paid" are all explicit states here.
 */
export function CheckoutPanel({ locale, initialOrder, planId }: Props) {
  const t = useTranslations('checkout')
  const [state, dispatch] = useReducer(checkoutPollReducer, {
    ...INITIAL_CHECKOUT_STATE,
    status: initialOrder.status,
  })

  const terminal = isTerminalPhase(state.phase)
  const { data, isFetching, refetch } = useQuery({
    queryKey: checkoutKeys.order(initialOrder.public_id),
    queryFn: () => getOrderStatusAction(initialOrder.public_id),
    refetchInterval: terminal ? false : CHECKOUT_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })

  useEffect(() => {
    if (!data) {
      return
    }

    if (data.ok) {
      dispatch({ type: 'order', order: data.order })
      return
    }

    dispatch({ type: 'error', messageKey: data.errorKey })
  }, [data])

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold leading-relaxed">{t('title')}</h1>
        <p className="text-sm text-foreground-muted">
          {t('qr.expiresIn', { time: formatDateTime(initialOrder.expires_at, locale) })}
        </p>
      </header>

      <OrderSummary order={initialOrder} locale={locale} />
      <CheckoutStateCard phase={state.phase} messageKey={state.messageKey} />

      {state.phase === 'awaiting_payment' ? (
        <>
          <PaymentInstructions order={initialOrder} />
          <div className="flex items-center gap-3">
            {isFetching ? <Spinner size="sm" label={t('polling')} /> : null}
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              {t('alreadyPaid')}
            </Button>
          </div>
        </>
      ) : null}

      {state.phase === 'paid' ? (
        <LinkButton href={`/${locale}/subscription`} variant="primary" size="md" fullWidth>
          {t('success.cta')}
        </LinkButton>
      ) : null}

      {state.phase === 'expired' || state.phase === 'failed' ? (
        <form action={retryPaymentAction} className="space-y-2">
          <input type="hidden" name="plan_id" value={planId} />
          <input type="hidden" name="locale" value={locale} />
          <Button type="submit" variant="primary" size="md" fullWidth>
            {state.phase === 'expired' ? t('expired.retry') : t('failed.retry')}
          </Button>
        </form>
      ) : null}

      {state.phase === 'error' ? (
        <Button variant="secondary" size="md" fullWidth onClick={() => void refetch()}>
          {t('alreadyPaid')}
        </Button>
      ) : null}

      <p className="text-xs leading-relaxed text-foreground-muted">
        {isTerminalStatus(initialOrder.status) ? t('secureNote') : t('polling')}
      </p>
    </div>
  )
}
