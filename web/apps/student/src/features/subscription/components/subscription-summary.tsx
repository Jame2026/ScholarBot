import { getTranslations } from 'next-intl/server'

import type { Subscription } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { Badge, Card } from '@scholarbot/ui'
import { formatDate } from '@scholarbot/utils'

import { CancelSubscriptionForm } from './cancel-subscription-form'

export interface Props {
  readonly subscription: Subscription | null
  readonly locale: Locale
}

const STATUS_BADGE: Readonly<Record<Subscription['status'], 'success' | 'warning' | 'neutral'>> = {
  active: 'success',
  grace: 'warning',
  expired: 'neutral',
  cancelled: 'neutral',
}

/**
 * Current subscription summary.
 *
 * Shows only what the backend reports (plan code, status, period dates) so the
 * free tier and grace periods are never misrepresented by the UI.
 */
export async function SubscriptionSummary({ subscription, locale }: Props) {
  const t = await getTranslations('subscription')

  if (!subscription) {
    return (
      <Card title={t('noSubscription')}>
        <p className="text-sm leading-relaxed text-foreground-muted">
          {t('noSubscriptionHint')}
        </p>
      </Card>
    )
  }

  const periodKey =
    subscription.cancel_at_period_end || subscription.status === 'expired'
      ? 'expiresOn'
      : 'renewsOn'

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {subscription.plan_code}
          <Badge variant={STATUS_BADGE[subscription.status]}>
            {t(`status.${subscription.status}`)}
          </Badge>
        </span>
      }
      description={t('currentPlan')}
      footer={subscription.cancel_at_period_end ? null : <CancelSubscriptionForm locale={locale} />}
    >
      <dl className="grid gap-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-foreground-muted">{t(periodKey, { date: '' })}</dt>
          <dd>{formatDate(subscription.current_period_end, locale)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-foreground-muted">{t('startedOn', { date: '' })}</dt>
          <dd>{formatDate(subscription.started_at, locale)}</dd>
        </div>
      </dl>
      {subscription.cancel_at_period_end ? (
        <p className="mt-2 text-xs text-warning-600">{t('cancel.success')}</p>
      ) : null}
    </Card>
  )
}
