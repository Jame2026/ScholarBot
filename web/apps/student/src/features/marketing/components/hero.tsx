import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'

import { LinkButton } from '@/shared/components/link-button'

export interface Props {
  readonly locale: Locale
}

/**
 * Landing hero.
 *
 * The CTAs are real links (navigation) styled as buttons via `LinkButton`, so the
 * page needs no client JavaScript and screen readers announce them correctly.
 */
export async function Hero({ locale }: Props) {
  const t = await getTranslations('marketing.hero')

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-12 sm:py-16">
      <p className="mb-3 inline-flex rounded-full bg-brand-100 px-3 py-1 text-xs font-medium text-brand-800">
        {t('eyebrow')}
      </p>
      <h1 className="text-3xl font-semibold leading-relaxed sm:text-4xl">{t('title')}</h1>
      <p className="mt-3 max-w-prose text-base leading-relaxed text-foreground-muted">
        {t('subtitle')}
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <LinkButton href={`/${locale}/lessons`} variant="primary" size="lg">
          {t('cta')}
        </LinkButton>
        <LinkButton href={`/${locale}/pricing`} variant="secondary" size="lg">
          {t('secondaryCta')}
        </LinkButton>
      </div>
      <p className="mt-4 text-xs text-foreground-muted">{t('trustNote')}</p>
    </section>
  )
}
