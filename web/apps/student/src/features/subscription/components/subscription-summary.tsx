import { getTranslations } from 'next-intl/server'

import type { Plan, Subscription } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatDate } from '@scholarbot/utils'

import { localizedText } from '@/shared/lib/localized-text'

import { CancelSubscriptionForm } from './cancel-subscription-form'

export interface Props {
  readonly subscription: Subscription | null
  readonly plan: Plan | null
  readonly locale: Locale
}

const STATUS_STYLE: Readonly<Record<Subscription['status'], string>> = {
  active: 'bg-success-container text-success-600',
  pending: 'bg-info-container text-on-info-container',
  past_due: 'bg-warning-container text-warning-600',
  canceled: 'bg-surface-container text-foreground-muted',
  expired: 'bg-surface-container text-foreground-muted',
}

/** The student's current plan, its period, and the cancel action. */
export async function SubscriptionSummary({ subscription, plan, locale }: Props) {
  const t = await getTranslations('subscription')

  if (!subscription) {
    return (
      <section className="rounded-3xl border border-border bg-surface-raised p-5">
        <h2 className="font-semibold leading-relaxed">{t('noSubscription')}</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">{t('noSubscriptionHint')}</p>
      </section>
    )
  }

  const ending = subscription.cancel_at_period_end || subscription.status !== 'active'
  const periodEnd = subscription.current_period_end
    ? formatDate(subscription.current_period_end, locale)
    : null

  return (
    <section className="space-y-3 rounded-3xl border border-border bg-surface-raised p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-foreground-muted">{t('currentPlan')}</p>
          <h2 className="text-lg font-semibold leading-relaxed">
            {plan ? localizedText(locale, plan.name_km, plan.name_en) : '—'}
          </h2>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLE[subscription.status]}`}>
          {t(`status.${subscription.status}`)}
        </span>
      </div>
      {periodEnd ? (
        <p className="text-sm text-foreground-muted">
          {ending ? t('expiresOn', { date: periodEnd }) : t('renewsOn', { date: periodEnd })}
        </p>
      ) : null}
      {subscription.cancel_at_period_end ? (
        <p className="text-sm text-warning-600">{t('cancel.success')}</p>
      ) : subscription.status === 'active' ? (
        <CancelSubscriptionForm locale={locale} />
      ) : null}
    </section>
  )
}
