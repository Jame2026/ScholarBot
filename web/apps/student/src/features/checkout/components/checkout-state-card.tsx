'use client'

import { useTranslations } from 'next-intl'

import { Card } from '@scholarbot/ui'

import type { CheckoutPhase } from '../types'

export interface Props {
  readonly phase: CheckoutPhase
  readonly messageKey: string | null
}

/** Title key per phase; the terminal ones have dedicated copy blocks. */
const TITLE_KEYS: Readonly<Record<CheckoutPhase, string>> = {
  awaiting_payment: 'checkout.status.pending',
  paid: 'checkout.success.title',
  failed: 'checkout.failed.title',
  expired: 'checkout.expired.title',
  refunded: 'checkout.success.title',
  error: 'errors.codes.unknown',
}

const DESCRIPTION_KEYS: Readonly<Record<CheckoutPhase, string | null>> = {
  awaiting_payment: 'checkout.pollingHint',
  paid: 'checkout.success.description',
  failed: 'checkout.failed.description',
  expired: 'checkout.expired.description',
  refunded: 'checkout.success.description',
  error: null,
}

/**
 * Phase card for checkout.
 *
 * `paid` is a statement about the backend's order status, not about the browser
 * having returned from the gateway.
 */
export function CheckoutStateCard({ phase, messageKey }: Props) {
  const t = useTranslations()
  const descriptionKey = DESCRIPTION_KEYS[phase]
  const description = descriptionKey ? t(descriptionKey) : null

  return (
    <Card title={t(TITLE_KEYS[phase])} className={phase === 'paid' ? 'border-brand-500' : undefined}>
      {description ? (
        <p className="text-sm leading-relaxed text-foreground-muted">{description}</p>
      ) : null}
      {phase === 'error' && messageKey ? (
        <p className="mt-2 text-sm text-foreground-muted">{t(messageKey)}</p>
      ) : null}
    </Card>
  )
}
