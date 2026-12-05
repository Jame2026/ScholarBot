import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { SignOutForm } from '@/features/auth'
import {
  getProfile,
  LanguageSwitcher,
  ProfileCard,
  UsageSummaryCard,
} from '@/features/profile'
import { getSubscription, SubscriptionSummary } from '@/features/subscription'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { toSessionIdentity } from '@/shared/lib/session-identity'

interface ProfilePageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Profile screen.
 *
 * Everything is server-rendered from `/me` and `/me/subscription` with `no-store`; the
 * only client affordances are the language switcher and the sign-out submit. It reads
 * two features (profile and subscription), which is the route's job to compose (§3).
 */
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

  const subscription = await getSubscription()

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold leading-relaxed">{t('title')}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">{t('subtitle')}</p>
      </header>

      <ProfileCard
        identity={toSessionIdentity(me)}
        createdAt={me.user.created_at}
        locale={locale}
      />
      <UsageSummaryCard usage={me.usage} />
      <SubscriptionSummary subscription={subscription} locale={locale} />

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4">
        <div>
          <h2 className="text-base font-semibold">{t('preferences.title')}</h2>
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
