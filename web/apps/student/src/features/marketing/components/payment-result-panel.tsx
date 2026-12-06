import { getTranslations } from 'next-intl/server'

import type { Order } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { Card } from '@scholarbot/ui'
import { formatMoney } from '@scholarbot/utils'

import { AppLink as Link } from '@/shared/components/app-link'

export interface Props {
  readonly locale: Locale
  readonly order: Order | null
}

/**
 * Payment result.
 *
 * The gateway's return URL carries no authority (FRONTEND_ARCHITECTURE.md §9.3):
 * the page re-reads `GET /orders/{id}` and reports that status. When the order
 * cannot be loaded the student sees a neutral "still pending" state, never a
 * success message.
 */
export async function PaymentResultPanel({ locale, order }: Props) {
  const t = await getTranslations()

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 p-4">
        <Card title={t('legal.paymentResult.title')}>
          <p className="text-sm leading-relaxed text-foreground-muted">
            {t('legal.paymentResult.pending')}
          </p>
        </Card>
        <div className="flex flex-col gap-2">
          <Link
            href={`/${locale}/subscription`}
            className="rounded-lg bg-brand-600 px-4 py-2 text-center text-white"
          >
            {t('checkout.success.cta')}
          </Link>
          <Link
            href={`/${locale}`}
            className="rounded-lg border border-border-strong px-4 py-2 text-center"
          >
            {t('legal.paymentResult.backHome')}
          </Link>
        </div>
      </div>
    )
  }

  const isPaid = order.status === 'paid'

  return (
    <div className="mx-auto w-full max-w-md space-y-4 p-4">
      <Card title={t('legal.paymentResult.title')}>
        <p className="text-sm leading-relaxed text-foreground-muted">
          {isPaid
            ? t('legal.paymentResult.success')
            : order.status === 'failed'
              ? t('legal.paymentResult.failed')
              : t('legal.paymentResult.pending')}
        </p>
        <p className="mt-2 text-sm font-medium">
          {formatMoney(Number(order.amount_minor), order.currency, locale)}
        </p>
        <p className="mt-1 font-mono text-xs text-foreground-muted">
          {t('legal.paymentResult.reference')}: {order.order_public_id}
        </p>
      </Card>

      <div className="flex flex-col gap-2">
        {isPaid ? (
          <Link
            href={`/${locale}/subscription`}
            className="rounded-lg bg-brand-600 px-4 py-2 text-center text-white"
          >
            {t('checkout.success.cta')}
          </Link>
        ) : (
          <Link
            href={`/${locale}/checkout/${order.order_public_id}`}
            className="rounded-lg bg-brand-600 px-4 py-2 text-center text-white"
          >
            {t('legal.paymentResult.backToApp')}
          </Link>
        )}
        <Link
          href={`/${locale}/lessons`}
          className="rounded-lg border border-border-strong px-4 py-2 text-center"
        >
          {t('lessons.reader.backToLessons')}
        </Link>
      </div>
    </div>
  )
}
