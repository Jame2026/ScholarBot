import { getTranslations } from 'next-intl/server'

import type { Plan } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatMoney } from '@scholarbot/utils'

import { dailyQuestions, selectDisplayPrice } from '@/features/subscription'
import { AppLink as Link } from '@/shared/components/app-link'
import { localizedText } from '@/shared/lib/localized-text'

export interface Props {
  readonly plan: Plan
  readonly locale: Locale
  readonly highlighted?: boolean
}

/** Public plan card; choosing it goes to the signed-in plans page. */
export async function PlanCard({ plan, locale, highlighted }: Props) {
  const t = await getTranslations()
  const price = selectDisplayPrice(plan.prices)
  const questions = dailyQuestions(plan)

  return (
    <article
      className={`flex h-full flex-col gap-4 rounded-3xl border p-5 ${highlighted ? 'border-brand-500 bg-brand-50' : 'border-border bg-surface-raised'}`}
    >
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{localizedText(locale, plan.name_km, plan.name_en)}</h3>
        {questions !== null ? (
          <p className="text-sm text-foreground-muted">{t('subscription.plans.questionsPerDay', { count: questions })}</p>
        ) : null}
      </div>
      <p className="text-2xl font-bold text-brand-700">
        {price ? formatMoney(price.amount_minor, price.currency, locale) : t('common.free')}
      </p>
      <Link
        href={`/${locale}/subscription`}
        className="mt-auto flex min-h-12 items-center justify-center rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
      >
        {t('marketing.pricing.cta')}
      </Link>
    </article>
  )
}
