import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { EmptyState } from '@scholarbot/ui'

import { getPlans, getSubscription, SubscriptionSummary } from '@/features/subscription'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { PlanCheckout } from '@/features/checkout'

interface SubscriptionPageProps {
  readonly params: Promise<{ locale: string }>
}

/** Plans: current subscription and KHQR checkout for each paid price. */
export default async function SubscriptionPage({ params }: SubscriptionPageProps) {
  const { locale: raw } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)
  const t = await getTranslations()

  const [subscription, plans] = await Promise.all([getSubscription(), getPlans().catch(() => [])])
  const currentPlan = plans.find((plan) => plan.id === subscription?.plan_id) ?? null

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold leading-relaxed">{t('subscription.plans.title')}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">{t('subscription.plans.subtitle')}</p>
      </header>

      <SubscriptionSummary subscription={subscription} plan={currentPlan} locale={locale} />

      {plans.length === 0 ? (
        <EmptyState title={t('marketing.pricing.noPlans')} />
      ) : (
        <PlanCheckout locale={locale} plans={plans} currentPlanId={subscription?.plan_id ?? null} />
      )}
    </div>
  )
}
