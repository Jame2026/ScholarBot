import { Suspense } from 'react'

import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import type { Plan } from '@scholarbot/api-client'
import { EmptyState } from '@scholarbot/ui'

import { TelegramSignInPrompt } from '@/features/auth'
import { CheckoutErrorNotice } from '@/features/marketing'
import { getPlans } from '@/features/subscription'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { PlanGrid } from '@/widgets/plan-picker'

interface PricingPageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Pricing page.
 *
 * Statically rendered per locale from the cached `plans` data (SEO + instant first
 * paint on slow networks). The only request-scoped part — the checkout failure notice —
 * is a client island reading `?checkoutError`, so nothing here reads cookies or headers.
 */
export default async function PricingPage({ params }: PricingPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const t = await getTranslations()

  let plans: Plan[] = []
  try {
    plans = await getPlans()
  } catch {
    plans = []
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold leading-relaxed">
          {t('marketing.pricing.title')}
        </h1>
        <p className="max-w-prose text-base leading-relaxed text-foreground-muted">
          {t('marketing.pricing.subtitle')}
        </p>
      </header>

      <Suspense fallback={null}>
        <CheckoutErrorNotice />
      </Suspense>

      {plans.length === 0 ? (
        <EmptyState title={t('marketing.pricing.noPlans')} />
      ) : (
        <PlanGrid plans={plans} locale={locale} />
      )}

      <section className="space-y-2 rounded-2xl border border-border p-4">
        <h2 className="text-base font-semibold">{t('auth.signIn.title')}</h2>
        <TelegramSignInPrompt />
      </section>
    </div>
  )
}
