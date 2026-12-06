import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { SignOutForm } from '@/features/auth'
import { getGrades } from '@/features/lessons'
import { getProfile, LanguageSwitcher, ProfileCard, UsageSummaryCard } from '@/features/profile'
import { getProgress, getTutorUsage } from '@/features/progress'
import { getPlans, getSubscription, SubscriptionSummary } from '@/features/subscription'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { localizedText } from '@/shared/lib/localized-text'

interface ProfilePageProps {
  readonly params: Promise<{ locale: string }>
}

/** Account: who you are, today's usage, your plan, language, sign out. */
export default async function ProfilePage({ params }: ProfilePageProps) {
  const { locale: raw } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)
  const t = await getTranslations('profile')

  const me = await getProfile()
  if (!me) {
    notFound()
  }

  const [subscription, plans, grades, usage, progress] = await Promise.all([
    getSubscription(),
    getPlans().catch(() => []),
    getGrades().catch(() => []),
    getTutorUsage(),
    getProgress(),
  ])
  const grade = grades.find((item) => item.id === me.grade_id)
  const plan = plans.find((item) => item.id === subscription?.plan_id) ?? null

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold leading-relaxed">{t('title')}</h1>

      <ProfileCard
        me={me}
        gradeName={grade ? localizedText(locale, grade.name_km, grade.name_en) : null}
        locale={locale}
      />
      <UsageSummaryCard usage={usage} progress={progress} />
      <SubscriptionSummary subscription={subscription} plan={plan} locale={locale} />

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-surface-raised p-5">
        <div>
          <h2 className="font-semibold">{t('preferences.title')}</h2>
          <p className="text-sm text-foreground-muted">{t('language')}</p>
        </div>
        <LanguageSwitcher />
      </section>

      <div className="flex justify-end">
        <SignOutForm locale={locale} />
      </div>
    </div>
  )
}
