import { Suspense } from 'react'

import { getTranslations } from 'next-intl/server'

import type { Plan } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'

import { FeatureGrid, Hero } from '@/features/marketing'
import { getPlans } from '@/features/subscription'
import { enableLocale } from '@/server/i18n'
import { PricingTeaser, PricingTeaserSkeleton } from '@/widgets/plan-picker'

interface HomePageProps {
  readonly params: Promise<{ locale: string }>
}

const HOW_STEPS = [
  { title: 'step1Title', body: 'step1Body' },
  { title: 'step2Title', body: 'step2Body' },
  { title: 'step3Title', body: 'step3Body' },
] as const

/**
 * Landing page.
 *
 * Static per locale: the hero, feature grid and how-it-works copy ship in the shell,
 * while the pricing block (which reads the `plans` cache) streams behind a Suspense
 * boundary so a slow API never delays first paint.
 */
export default async function HomePage({ params }: HomePageProps) {
  const { locale: raw } = await params
  const locale = enableLocale(raw)
  const t = await getTranslations('marketing.howItWorks')

  return (
    <>
      <Hero locale={locale} />
      <FeatureGrid />
      <Suspense fallback={<PricingTeaserSkeleton />}>
        <HomePricing locale={locale} />
      </Suspense>
      <section className="mx-auto w-full max-w-5xl px-4 pb-16">
        <h2 className="text-xl font-semibold leading-relaxed">{t('title')}</h2>
        <ol className="mt-4 space-y-4">
          {HOW_STEPS.map((step) => (
            <li
              key={step.title}
              className="rounded-2xl border border-border bg-surface-raised p-4"
            >
              <h3 className="text-base font-semibold leading-relaxed">{t(step.title)}</h3>
              <p className="mt-1 text-sm leading-relaxed text-foreground-muted">{t(step.body)}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}

/**
 * Streamed pricing block.
 *
 * A failing API degrades to "no plans" rather than breaking the whole landing page —
 * the public site must stay up even when the backend is unhealthy.
 */
async function HomePricing({ locale }: { locale: Locale }) {
  let plans: Plan[] = []

  try {
    plans = await getPlans()
  } catch {
    plans = []
  }

  return <PricingTeaser plans={plans} locale={locale} />
}
