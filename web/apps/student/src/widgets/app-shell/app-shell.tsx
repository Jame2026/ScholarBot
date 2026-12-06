import { getTranslations } from 'next-intl/server'

import type { Grade, MeResponse, UsageSummary } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatNumber } from '@scholarbot/utils'

import { LanguageSwitcher } from '@/features/profile'
import { AppLink as Link } from '@/shared/components/app-link'
import { SchoolIcon } from '@/shared/components/icons'
import { localizedText } from '@/shared/lib/localized-text'

import { AppNav } from './app-nav'

export interface Props {
  readonly locale: Locale
  readonly me: MeResponse
  readonly grade: Grade | null
  readonly usage: UsageSummary | null
  readonly children: React.ReactNode
}

/** Authenticated student shell: brand + grade, AI quota, language, and navigation. */
export async function AppShell({ locale, me, grade, usage, children }: Props) {
  const t = await getTranslations()
  const labels = {
    main: t('nav.mainLabel'),
    lessons: t('nav.lessons'),
    tutor: t('nav.tutorShort'),
    progress: t('nav.progress'),
    plans: t('nav.plans'),
    account: t('nav.account'),
  }
  const gradeLabel = grade ? localizedText(locale, grade.name_km, grade.name_en) : me.display_name

  return (
    <div className="flex min-h-dvh flex-col pb-24 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl items-center gap-3 px-4 md:min-h-16">
          <Link href={`/${locale}/lessons`} className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
              <SchoolIcon size={20} />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold leading-tight">{t('common.appName')}</span>
              <span className="block truncate text-xs text-foreground-muted">{gradeLabel}</span>
            </span>
          </Link>

          <div className="flex-1">
            <div className="flex justify-center">
              <AppNav locale={locale} labels={labels} variant="top" />
            </div>
          </div>

          {usage && usage.limit > 0 ? (
            <Link
              href={`/${locale}/tutor`}
              aria-label={t('nav.quotaLabel', { used: usage.used, limit: usage.limit })}
              className="inline-flex min-h-9 shrink-0 items-center rounded-full bg-info-container px-3 text-xs font-medium text-on-info-container"
            >
              {formatNumber(usage.used, locale)}/{formatNumber(usage.limit, locale)} AI
            </Link>
          ) : null}
          <LanguageSwitcher />
        </div>
      </header>

      <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6">
        {children}
      </main>

      <AppNav locale={locale} labels={labels} variant="bottom" />
    </div>
  )
}
