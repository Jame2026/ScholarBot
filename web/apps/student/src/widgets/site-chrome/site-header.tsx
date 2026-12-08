import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'

import { LanguageSwitcher } from '@/features/profile'
import { AppLink as Link } from '@/shared/components/app-link'
import { Logo } from '@/shared/components/logo'

export interface Props {
  readonly locale: Locale
}

/**
 * Public site header.
 *
 * Server component: the nav is plain links, so the marketing pages stay static and
 * crawlable. Only the language switcher is interactive; it comes from the profile
 * feature, which owns the preference and its Server Action — the chrome widget only
 * places it (§3: widgets compose features).
 */
export async function SiteHeader({ locale }: Props) {
  const t = await getTranslations()
  const linkClass =
    'inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-foreground-muted hover:bg-surface-muted dark:hover:bg-surface-raised'

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex min-h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
        <Link href={`/${locale}`} className="flex items-center">
          <Logo size={32} />
        </Link>

        <nav aria-label={t('nav.mainLabel')} className="flex items-center gap-1">
          <Link href={`/${locale}/pricing`} className={linkClass}>
            {t('nav.pricing')}
          </Link>
          <Link href={`/${locale}/lessons`} className={linkClass}>
            {t('nav.lessons')}
          </Link>
          <LanguageSwitcher />
        </nav>
      </div>
    </header>
  )
}
