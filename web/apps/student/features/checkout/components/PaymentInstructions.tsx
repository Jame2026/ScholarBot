'use client'

import { useState } from 'react'

import { useTranslations } from 'next-intl'

import { Button } from '@scholarbot/ui'

import type { OrderSnapshot } from '../types'

export interface Props {
  readonly order: OrderSnapshot
}

/**
 * Payment instructions.
 *
 * Only data is rendered: a gateway `payment_url` the student opens themselves and
 * the raw `qr_string` as copyable text. Backend-provided HTML is never injected,
 * and no card data ever touches this app (§9.3).
 */
export function PaymentInstructions({ order }: Props) {
  const t = useTranslations('checkout.qr')
  const checkout = useTranslations('checkout')
  const common = useTranslations('common')
  const [copied, setCopied] = useState(false)

  const copyQr = async () => {
    if (!order.qr_string) {
      return
    }

    try {
      await navigator.clipboard.writeText(order.qr_string)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <h2 className="text-base font-semibold">{t('title')}</h2>
      <p className="text-sm leading-relaxed text-foreground-muted">{t('hint')}</p>

      {order.qr_string ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground-muted">{t('alt')}</p>
          <code className="block break-all rounded-lg bg-surface-muted p-3 font-mono text-xs leading-relaxed">
            {order.qr_string}
          </code>
          <Button variant="secondary" size="sm" onClick={() => void copyQr()}>
            {copied ? common('copied') : t('copyAmount')}
          </Button>
        </div>
      ) : null}

      {order.payment_url ? (
        <Button
          variant="primary"
          size="md"
          fullWidth
          render={<a href={order.payment_url} rel="noreferrer noopener" target="_blank" />}
        >
          {checkout('openPaymentLink')}
        </Button>
      ) : (
        <p className="text-sm text-warning-600">{t('openApp')}</p>
      )}
    </section>
  )
}
