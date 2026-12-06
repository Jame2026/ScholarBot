'use client'

import { useState, useTransition } from 'react'

import { useTranslations } from 'next-intl'

import type { Plan, PlanPrice } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatMoney } from '@scholarbot/utils'

import { startCheckoutAction } from '../actions/start-checkout-action'
import type { OrderSnapshot } from '../types'
import { CheckoutPanel } from './checkout-panel'
import { billingCycleKey, dailyQuestions, paidPrices } from '@/features/subscription/lib/plan-helpers'
import { localizedText } from '@/shared/lib/localized-text'

export interface Props {
  readonly locale: Locale
  readonly plans: readonly Plan[]
  readonly currentPlanId: string | null
}

interface ActiveCheckout {
  readonly order: OrderSnapshot
  readonly planLabel: string
  readonly planDetail: string
}

/** Plan cards with one KHQR button per paid price; the checkout opens in place. */
export function PlanCheckout({ locale, plans, currentPlanId }: Props) {
  const t = useTranslations()
  const [active, setActive] = useState<ActiveCheckout | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [pendingPrice, setPendingPrice] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const describe = (plan: Plan) => {
    const questions = dailyQuestions(plan)
    return questions === null ? '' : t('subscription.plans.questionsPerDay', { count: questions })
  }

  const start = (plan: Plan, price: PlanPrice) => {
    setErrorKey(null)
    setPendingPrice(price.id)
    startTransition(async () => {
      const result = await startCheckoutAction(price.id)
      setPendingPrice(null)
      if (!result.ok) {
        setErrorKey(result.errorKey)
        return
      }
      setActive({
        order: result.order,
        planLabel: `${localizedText(locale, plan.name_km, plan.name_en)} · ${t(`checkout.${billingCycleKey(price)}`)}`,
        planDetail: describe(plan),
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    })
  }

  if (active) {
    return (
      <div className="mx-auto w-full max-w-xl space-y-4">
        <CheckoutPanel
          locale={locale}
          order={active.order}
          planLabel={active.planLabel}
          planDetail={active.planDetail}
        />
        <button
          type="button"
          onClick={() => setActive(null)}
          className="block w-full text-center text-sm text-foreground-muted underline-offset-2 hover:underline"
        >
          {t('subscription.plans.backToPlans')}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {errorKey ? (
        <p
          role="alert"
          className="rounded-2xl border border-danger-500/40 bg-danger-container p-3 text-sm text-danger-600"
        >
          {t(errorKey.startsWith('errors.') ? errorKey : 'errors.codes.unknown')}
        </p>
      ) : null}
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const prices = paidPrices(plan)
          const current = plan.id === currentPlanId
          return (
            <li
              key={plan.id}
              className={`flex flex-col gap-4 rounded-3xl border p-5 ${current ? 'border-brand-500 bg-brand-50' : 'border-border bg-surface-raised'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold leading-relaxed">
                    {localizedText(locale, plan.name_km, plan.name_en)}
                  </h3>
                  <p className="text-sm text-foreground-muted">{describe(plan)}</p>
                </div>
                {current ? (
                  <span className="shrink-0 rounded-full bg-success-container px-3 py-1 text-xs font-medium text-success-600">
                    {t('subscription.plans.current')}
                  </span>
                ) : null}
              </div>

              {prices.length === 0 ? (
                <p className="mt-auto text-xl font-bold text-brand-700">{t('common.free')}</p>
              ) : (
                <div className="mt-auto space-y-2">
                  {prices.map((price) => (
                    <button
                      key={price.id}
                      type="button"
                      disabled={pendingPrice !== null}
                      onClick={() => start(plan, price)}
                      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-70"
                    >
                      <span>
                        {pendingPrice === price.id
                          ? t('checkout.creatingOrder')
                          : `${t('subscription.plans.payKhqr')} · ${t(`checkout.${billingCycleKey(price)}`)}`}
                      </span>
                      <span>{formatMoney(price.amount_minor, price.currency, locale)}</span>
                    </button>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
