import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'

import { PasswordSignInForm, TelegramSignInPrompt } from '@/features/auth'
import { enableLocale } from '@/server/i18n'
import { LinkButton } from '@/shared/components/link-button'
import { SchoolIcon } from '@/shared/components/icons'
import { isValidLocale } from '@/shared/lib/locale'

interface LoginPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Sign in with email/phone + password on the web, or with Telegram. */
export default async function LoginPage({ params, searchParams }: LoginPageProps) {
  // Rendered per request so the CSP nonce reaches the scripts; a static page could not hydrate.
  await connection()
  const { locale: raw } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)
  const t = await getTranslations()
  const rawNext = (await searchParams).next
  const next = typeof rawNext === 'string' ? rawNext : null

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <header className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
          <SchoolIcon size={24} />
        </span>
        <div>
          <h1 className="text-2xl font-semibold leading-relaxed">{t('auth.signIn.title')}</h1>
          <p className="text-sm leading-relaxed text-foreground-muted">{t('auth.password.subtitle')}</p>
        </div>
      </header>

      <section className="rounded-3xl border border-border bg-surface-raised p-5">
        <PasswordSignInForm next={next} />
      </section>

      <p className="text-center text-sm text-foreground-muted">{t('auth.password.or')}</p>

      <section className="space-y-3 rounded-3xl border border-border bg-surface-raised p-5">
        <TelegramSignInPrompt />
      </section>

      <LinkButton href={`/${locale}`} variant="ghost" size="sm">
        {t('common.back')}
      </LinkButton>
    </main>
  )
}
