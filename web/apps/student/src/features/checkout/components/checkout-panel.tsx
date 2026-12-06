'use client'

import { useEffect, useReducer, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { useFormatter, useTranslations } from 'next-intl'

import type { Locale } from '@scholarbot/i18n'
import { Spinner } from '@scholarbot/ui'
import { formatMoney } from '@scholarbot/utils'

import { AppLink as Link } from '@/shared/components/app-link'
import { CheckCircleIcon } from '@/shared/components/icons'

import { getOrderStatusAction } from '../actions/get-order-status-action'
import { checkoutKeys } from '../queries/keys'
import { checkoutPollReducer, isTerminalPhase } from '../queries/checkout-poll-reducer'
import { CHECKOUT_POLL_INTERVAL_MS, INITIAL_CHECKOUT_STATE, type OrderSnapshot } from '../types'
import { CheckoutStateCard } from './checkout-state-card'

export interface Props {
  readonly locale: Locale
  readonly order: OrderSnapshot
  /** e.g. "Pro · 1 month"; omitted on the status-only route. */
  readonly planLabel?: string
  readonly planDetail?: string
}

/** KHQR checkout: plan summary, QR payload, expiry, and polling until the backend settles. */
export function CheckoutPanel({ locale, order, planLabel, planDetail }: Props) {
  const t = useTranslations('checkout')
  const format = useFormatter()
  const [copied, setCopied] = useState(false)
  const [state, dispatch] = useReducer(checkoutPollReducer, {
    ...INITIAL_CHECKOUT_STATE,
    status: order.status,
  })
  const terminal = isTerminalPhase(state.phase)

  const { data, isFetching, refetch } = useQuery({
    queryKey: checkoutKeys.order(order.order_public_id),
    queryFn: () => getOrderStatusAction(order.order_public_id),
    refetchInterval: terminal ? false : CHECKOUT_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })

  useEffect(() => {
    if (!data) return
    if (data.ok) dispatch({ type: 'order', order: data.order })
    else dispatch({ type: 'error', messageKey: data.errorKey })
  }, [data])

  const copyPayload = async () => {
    if (!order.qr_payload) return
    try {
      await navigator.clipboard.writeText(order.qr_payload)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const amount = formatMoney(order.amount_minor, order.currency, locale)
  const expires = format.dateTime(new Date(order.expires_at), { hour: '2-digit', minute: '2-digit' })

  return (
    <section aria-labelledby="checkout-title" className="space-y-4">
      <header className="space-y-1">
        <h2 id="checkout-title" className="text-2xl font-semibold leading-relaxed">
          {t('khqr.title')}
        </h2>
        <p className="text-sm text-foreground-muted">
          {planLabel ? t('khqr.subtitle', { plan: planLabel }) : t('qr.hint')}
        </p>
      </header>

      <div className="flex items-start justify-between gap-4 rounded-3xl border border-border bg-brand-50 p-5">
        <div className="min-w-0">
          <p className="font-semibold leading-relaxed">{planLabel ?? t('orderSummary')}</p>
          {planDetail ? <p className="text-sm text-foreground-muted">{planDetail}</p> : null}
        </div>
        <p className="shrink-0 text-end text-xl font-bold text-brand-700">{amount}</p>
      </div>

      {state.phase === 'awaiting_payment' ? (
        <div className="space-y-4 rounded-3xl border border-border bg-surface-raised p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-danger-container px-3 py-1 text-xs font-semibold text-danger-600">
              {t('khqr.badge')}
            </span>
            <span className="font-mono text-sm text-foreground-muted">
              {t('khqr.expires', { time: expires })}
            </span>
          </div>

          {order.qr_payload ? (
            <div className="mx-auto max-w-xs space-y-2 rounded-2xl border border-border bg-white p-4 text-center text-neutral-900">
              <p className="text-xs font-medium">{t('qr.alt')}</p>
              <code className="block max-h-32 overflow-auto break-all font-mono text-xs leading-relaxed">
                {order.qr_payload}
              </code>
              <button
                type="button"
                onClick={() => void copyPayload()}
                className="min-h-10 rounded-full border border-border px-4 text-sm font-medium"
              >
                {copied ? t('khqr.copied') : t('khqr.copy')}
              </button>
            </div>
          ) : (
            <p className="text-sm text-foreground-muted">{t('khqr.noQr')}</p>
          )}

          {order.payment_url ? (
            <a
              href={order.payment_url}
              rel="noreferrer noopener"
              target="_blank"
              className="block text-center text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
            >
              {t('openPaymentLink')}
            </a>
          ) : null}

          <p className="text-center font-mono text-sm text-foreground-muted">
            {t('khqr.order', { id: order.order_public_id })}
          </p>

          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-70"
          >
            {isFetching ? <Spinner size="sm" label={t('polling')} /> : <CheckCircleIcon size={18} />}
            {t('khqr.checkStatus')}
          </button>
          <p className="text-center text-xs text-foreground-muted">{t('pollingHint')}</p>
        </div>
      ) : (
        <CheckoutStateCard phase={state.phase} messageKey={state.messageKey} />
      )}

      {state.phase === 'paid' ? (
        <Link
          href={`/${locale}/lessons`}
          className="flex min-h-12 items-center justify-center rounded-full bg-brand-600 px-5 text-sm font-semibold text-white"
        >
          {t('success.cta')}
        </Link>
      ) : null}
      {state.phase === 'expired' || state.phase === 'failed' || state.phase === 'error' ? (
        <Link
          href={`/${locale}/subscription`}
          className="flex min-h-12 items-center justify-center rounded-full border border-brand-600 px-5 text-sm font-semibold text-brand-700"
        >
          {state.phase === 'expired' ? t('expired.retry') : t('failed.retry')}
        </Link>
      ) : null}
    </section>
  )
}
