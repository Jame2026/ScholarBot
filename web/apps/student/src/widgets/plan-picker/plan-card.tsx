import { getTranslations } from 'next-intl/server'

import type { Plan } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { Badge, Button, Card } from '@scholarbot/ui'
import { formatMoney } from '@scholarbot/utils'

import { createOrderAction } from '@/features/checkout'
import { planDaysLabel, selectDisplayPrice } from '@/features/subscription'
import { localizedText } from '@/shared/lib/localized-text'

export interface Props {
  readonly plan: Plan
  readonly locale: Locale
  readonly highlighted?: boolean
}

/**
 * One plan card.
 *
 * The price is rendered from `plan_prices` via `formatMoney(amount_minor,
 * currency)` — the UI never hard-codes a price. Subscribing submits a form to the
 * `createOrderAction` Server Action, which is also where the session is checked.
 */
export async function PlanCard({ plan, locale, highlighted }: Props) {
  const t = await getTranslations()
  const price = selectDisplayPrice(plan.prices)

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {localizedText(locale, plan.name_km, plan.name_en)}
          {highlighted ? <Badge variant="success">{t('marketing.pricing.popular')}</Badge> : null}
        </span>
      }
      description={localizedText(locale, plan.description_km, plan.description_en)}
      className={highlighted ? 'border-brand-500' : undefined}
      footer={
        <form action={createOrderAction} className="w-full">
          <input type="hidden" name="plan_id" value={plan.public_id} />
          {price ? <input type="hidden" name="plan_price_id" value={price.public_id} /> : null}
          <input type="hidden" name="locale" value={locale} />
          <Button type="submit" variant={highlighted ? 'primary' : 'secondary'} size="md" fullWidth>
            {t('checkout.selectPlan')}
          </Button>
        </form>
      }
    >
      <div className="space-y-1">
        <p className="text-2xl font-semibold">
          {price
            ? formatMoney(Number(price.amount_minor), price.currency, locale)
            : t('marketing.pricing.noPlans')}
        </p>
        <p className="text-sm text-foreground-muted">
          {t('checkout.durationDays', { days: planDaysLabel(plan.days) })}
        </p>
      </div>
    </Card>
  )
}
