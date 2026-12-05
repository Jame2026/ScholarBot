import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@scholarbot/ui'

import { SignOutForm } from '@/features/auth'
import { getPlans, getSubscription, SubscriptionSummary } from '@/features/subscription'
import { PlanGrid } from '@/widgets/plan-picker'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'

interface SubscriptionPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * Subscription screen.
 *
 * Plans are cacheable reference data (`plans` tag); the current subscription is
 * `no-store`. Choosing a plan submits the `createOrderAction` Server Action (inside the
 * `plan-picker` widget), which creates the order and redirects to checkout.
 *
 * `?checkoutError=<i18n key>` is written by that action when the order cannot be
 * created; the key is validated to be a catalog path before it is rendered.
 */
export default async function SubscriptionPage({ params, searchParams }: SubscriptionPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const t = await getTranslations()
  const query = await searchParams
  const checkoutError = typeof query.checkoutError === 'string' ? query.checkoutError : null

  const [subscription, plans] = await Promise.all([getSubscription(), getPlans().catch(() => [])])

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold leading-relaxed">{t('subscription.title')}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">
          {t('subscription.subtitle')}
        </p>
      </header>

      {checkoutError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-danger-600"
        >
          {t(checkoutError.startsWith('errors.') ? checkoutError : 'errors.codes.unknown')}
        </p>
      ) : null}

      <SubscriptionSummary subscription={subscription} locale={locale} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold leading-relaxed">{t('checkout.selectPlan')}</h2>
        {plans.length === 0 ? (
          <EmptyState title={t('marketing.pricing.noPlans')} />
        ) : (
          <PlanGrid plans={plans} locale={locale} />
        )}
      </section>

      <div className="flex justify-end">
        <SignOutForm locale={locale} />
      </div>
    </div>
  )
}
