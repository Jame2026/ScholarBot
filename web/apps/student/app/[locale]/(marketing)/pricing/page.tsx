import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import type { Plan } from '@scholarbot/api-client'
import { EmptyState } from '@scholarbot/ui'

import { TelegramSignInPrompt } from '@/features/auth'
import { PlanGrid, getPlans, getSubscription } from '@/features/subscription'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface PricingPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * Pricing page.
 *
 * Public and cacheable: plans come from the tagged `plans` cache. The student's
 * current subscription is read with `no-store` only when a session exists, so the
 * page still renders for visitors.
 */
export default async function PricingPage({ params, searchParams }: PricingPageProps) {
  const { locale: raw } = await params
  const { checkoutError } = await searchParams

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const t = await getTranslations()
  const pricing = await getTranslations('marketing.pricing')

  let plans: Plan[] = []
  try {
    plans = await getPlans()
  } catch {
    plans = []
  }

  const subscription = await getSubscription()

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold leading-relaxed">{pricing('title')}</h1>
        <p className="max-w-prose text-base leading-relaxed text-foreground-muted">
          {pricing('subtitle')}
        </p>
      </header>

      {typeof checkoutError === 'string' && checkoutError !== '' ? (
        <p
          role="alert"
          className="rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-danger-600"
        >
          {t(checkoutError.startsWith('errors.') ? checkoutError : 'errors.codes.unknown')}
        </p>
      ) : null}

      {plans.length === 0 ? (
        <EmptyState title={pricing('noPlans')} />
      ) : (
        <PlanGrid plans={plans} locale={locale} />
      )}

      <section className="space-y-2 rounded-2xl border border-border p-4">
        <h2 className="text-base font-semibold">{t('auth.signIn.title')}</h2>
        <TelegramSignInPrompt />
      </section>

      {subscription ? (
        <p className="text-sm text-foreground-muted">
          {t('subscription.currentPlan')}
        </p>
      ) : null}
    </div>
  )
}
