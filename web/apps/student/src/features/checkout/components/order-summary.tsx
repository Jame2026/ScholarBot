'use client'

import { useTranslations } from 'next-intl'

import type { Locale } from '@scholarbot/i18n'
import { formatMoney } from '@scholarbot/utils'

import type { OrderSnapshot } from '../types'

export interface Props {
  readonly order: OrderSnapshot
  readonly locale: Locale
}

/** Formats the order amount from minor units — never from float math. */
export function orderAmountLabel(order: OrderSnapshot, locale: Locale): string {
  return formatMoney(Number(order.amount_minor), order.currency, locale)
}

/**
 * Order summary.
 *
 * The amount is rendered from the backend's `amount_minor` + `currency` through the
 * shared money helper (§9.3); the checkout UI never computes or guesses a price.
 *
 * Client-side because the checkout panel polls in the browser and a Server Component
 * cannot be awaited from a client parent. It renders no interactivity itself, so it
 * stays a leaf in the client tree.
 */
export function OrderSummary({ order, locale }: Props) {
  const t = useTranslations('checkout')

  return (
    <dl className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm">
      <div>
        <dt className="text-foreground-muted">{t('orderSummary')}</dt>
        <dd className="font-mono text-xs text-foreground-muted">{order.public_id}</dd>
      </div>
      <div className="text-right">
        <dt className="text-foreground-muted">{t('total')}</dt>
        <dd className="text-lg font-semibold">{orderAmountLabel(order, locale)}</dd>
      </div>
    </dl>
  )
}
