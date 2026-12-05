import type { Metadata } from 'next'
import type { AbstractIntlMessages } from 'next-intl'
import { NextIntlClientProvider } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { DocumentLocaleSync } from '@/shared/components/document-locale-sync'
import { routing } from '@/i18n/routing'
import { ThemeProvider } from '@/providers/theme-provider'
import { enableLocale, messagesFor } from '@/server/i18n'
import { isValidLocale, resolveLocale } from '@/shared/lib/locale'

interface LocaleLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/** Both locales are prerendered so the marketing site is static. */
export function generateStaticParams(): Array<{ locale: string }> {
  return routing.locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: LocaleLayoutProps): Promise<Metadata> {
  const { locale: raw } = await params
  const locale = resolveLocale(raw)
  const t = await getTranslations({ locale })

  return {
    title: {
      default: t('common.appName'),
      template: `%s · ${t('common.appName')}`,
    },
    description: t('common.tagline'),
    alternates: {
      canonical: `/${locale}`,
      languages: {
        km: '/km',
        en: '/en',
      },
    },
    openGraph: {
      siteName: t('common.appName'),
      locale: locale === 'km' ? 'km_KH' : 'en_US',
    },
  }
}

/**
 * Locale segment layout.
 *
 * Validates the segment (anything unknown is a 404 rather than a silent
 * fallback), primes next-intl for static rendering, and provides the catalog to
 * every client component below.
 */
export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const messages: AbstractIntlMessages = messagesFor(locale)

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <DocumentLocaleSync locale={locale} />
      <ThemeProvider>{children}</ThemeProvider>
    </NextIntlClientProvider>
  )
}
