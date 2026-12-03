import { getTranslations } from 'next-intl/server'

import type { Plan } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatMoney } from '@scholarbot/utils'

import { Link } from '@/i18n/navigation'

import { PlanGrid } from '@/features/subscription'
import { selectDisplayPrice } from '@/features/subscription/lib/planHelpers'

export interface Props {
  readonly plans: readonly Plan[]
  readonly locale: Locale
}

/**
 * Marketing pricing block.
 *
 * Plans are server-rendered from `plans`/`plan_prices`; the link leads to the full
 * pricing page where the order is created.
 */
export async function PricingTeaser({ plans, locale }: Props) {
  const t = await getTranslations('marketing.pricing')

  if (plans.length === 0) {
    return null
  }

  const cheapest = plans[0] ?? null
  const price = cheapest ? selectDisplayPrice(cheapest.prices) : null

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-14">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold leading-relaxed">{t('title')}</h2>
          <p className="mt-1 text-sm text-foreground-muted">{t('subtitle')}</p>
          {price ? (
            <p className="mt-1 text-sm font-medium">
              {formatMoney(Number(price.amount_minor), price.currency, locale)}
            </p>
          ) : null}
        </div>
        <Link
          href={`/${locale}/pricing`}
          className="text-sm text-brand-700 underline-offset-2 hover:underline"
        >
          {t('cta')}
        </Link>
      </div>
      <PlanGrid plans={plans.slice(0, 2)} locale={locale} />
    </section>
  )
}
