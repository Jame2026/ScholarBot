import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import {
  LanguageSwitcher,
  ProfileCard,
  SignOutForm,
  UsageSummaryCard,
  getProfile,
} from '@/features/profile'
import { SubscriptionSummary, getSubscription } from '@/features/subscription'
import { toSessionIdentity } from '@/features/auth'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface ProfilePageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Profile screen.
 *
 * Everything is server-rendered from `/me` and `/me/subscription` with
 * `no-store`; the only client affordances are the language switcher and the
 * sign-out submit.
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
