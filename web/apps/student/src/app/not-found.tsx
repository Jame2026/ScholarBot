import { defaultLocale } from '@scholarbot/i18n'
import { getTranslations } from 'next-intl/server'

import { AppLink as Link } from '@/shared/components/app-link'
import { localePath } from '@/shared/lib/locale'

/**
 * Global 404.
 *
 * The visitor landed outside any locale segment, so the shell locale (`km`) supplies the
 * copy and the link sends them to the localized home page.
 */
export default async function NotFound() {
  const t = await getTranslations({ locale: defaultLocale, namespace: 'errors.notFound' })

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="max-w-prose text-base leading-relaxed text-foreground-muted">
        {t('description')}
      </p>
      <Link
        href={localePath(defaultLocale, '/')}
        className="rounded-lg bg-brand-600 px-4 py-2 text-white"
      >
        {t('backHome')}
      </Link>
    </main>
  )
}
