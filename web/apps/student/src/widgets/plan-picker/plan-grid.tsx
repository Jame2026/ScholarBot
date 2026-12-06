import { getTranslations } from 'next-intl/server'

import type { Plan } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { EmptyState } from '@scholarbot/ui'

import { PlanCard } from './plan-card'

export interface Props {
  readonly plans: readonly Plan[]
  readonly locale: Locale
}

/** Public plan cards, cheapest first. */
export async function PlanGrid({ plans, locale }: Props) {
  const t = await getTranslations('marketing.pricing')
  if (plans.length === 0) {
    return <EmptyState title={t('noPlans')} />
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} locale={locale} highlighted={plan.tier === 'pro'} />
      ))}
    </div>
  )
}
