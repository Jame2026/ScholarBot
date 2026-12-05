import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'
import { formatDate } from '@scholarbot/utils'

import { AppLink as Link } from '@/shared/components/app-link'

export interface Props {
  readonly locale: Locale
  readonly namespace: 'terms' | 'privacy'
  readonly sectionKeys: readonly string[]
}

/** Build-time revision date shown on legal pages (ISO date, formatted per locale). */
const LEGAL_REVISION_DATE = '2026-01-01'

/**
 * Legal document body.
 *
 * Section keys come from the page (`terms`/`privacy`) and each resolves one
 * catalog paragraph — no legal copy lives in components. The revision date is
 * formatted with the shared date helper so both locales read naturally.
 */
export async function LegalSections({ locale, namespace, sectionKeys }: Props) {
  const t = await getTranslations(`legal.${namespace}`)

  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold leading-relaxed">{t('title')}</h1>
      <p className="mt-2 text-sm text-foreground-muted">
        {t('lastUpdated', { date: formatDate(LEGAL_REVISION_DATE, locale) })}
      </p>
      <p className="mt-4 text-base leading-relaxed text-foreground-muted">
        {t('intro')}
      </p>

      <div className="mt-6 space-y-4">
        {sectionKeys.map((key) => (
          <p key={key} className="text-base leading-relaxed text-foreground-muted">
            {t(key)}
          </p>
        ))}
      </div>

      <p className="mt-8 text-sm">
        <Link
          href={`/${locale}`}
          className="text-brand-700 underline-offset-2 hover:underline"
        >
          {t('contact')}
        </Link>
      </p>
    </article>
  )
}
