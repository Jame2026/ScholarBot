import { getTranslations } from 'next-intl/server'

import type { Plan } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { EmptyState } from '@scholarbot/ui'

import { PlanCard } from './plan-card'

export interface Props {
  readonly plans: readonly Plan[]
  readonly locale: Locale
}

/**
 * Plan grid.
 *
 * Server-rendered from the `plans`/`plan_prices` payload; the first plan is
 * highlighted as the popular one (a presentation choice, not a business rule).
 */
export async function PlanGrid({ plans, locale }: Props) {
  const t = await getTranslations('marketing.pricing')

  if (plans.length === 0) {
    return <EmptyState title={t('noPlans')} />
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {plans.map((plan, index) => (
        <PlanCard key={plan.public_id} plan={plan} locale={locale} highlighted={index === 0} />
      ))}
    </div>
  )
}
