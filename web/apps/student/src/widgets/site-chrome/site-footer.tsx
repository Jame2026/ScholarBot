import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'

import { AppLink as Link } from '@/shared/components/app-link'

export interface Props {
  readonly locale: Locale
}

/** Public site footer with legal links (terms, privacy). */
export async function SiteFooter({ locale }: Props) {
  const t = await getTranslations()

  return (
    <footer className="border-t border-border bg-surface-muted">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-foreground-muted">
        <nav aria-label={t('marketing.footer.legal')} className="flex flex-wrap gap-4">
          <Link href={`/${locale}/legal/terms`} className="underline-offset-2 hover:underline">
            {t('legal.terms.title')}
          </Link>
          <Link href={`/${locale}/legal/privacy`} className="underline-offset-2 hover:underline">
            {t('legal.privacy.title')}
          </Link>
        </nav>
        <p className="text-xs text-foreground-muted">{t('marketing.footer.copyright')}</p>
      </div>
    </footer>
  )
}
