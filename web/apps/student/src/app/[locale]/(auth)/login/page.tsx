import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { TelegramSignInPrompt } from '@/features/auth'
import { enableLocale } from '@/server/i18n'
import { LinkButton } from '@/shared/components/link-button'
import { isValidLocale } from '@/shared/lib/locale'

interface LoginPageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Sign-in page for the browser surface.
 *
 * Inside Telegram the sign-in happens automatically from `initData` (the Mini App entry
 * handles it); in a normal browser the student is sent to the bot, which issues the
 * login the Route Handler exchanges for the same httpOnly session cookie (§6). It is a
 * Server Component with one client island — the prompt — so the page costs almost no
 * JavaScript.
 */
export default async function LoginPage({ params }: LoginPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const t = await getTranslations()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold leading-relaxed">{t('auth.signIn.title')}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">
          {t('auth.signIn.subtitle')}
        </p>
      </header>

      <section className="space-y-3 rounded-2xl border border-border p-4">
        <TelegramSignInPrompt />
      </section>

      <LinkButton href={`/${locale}`} variant="ghost" size="sm">
        {t('common.back')}
      </LinkButton>
    </main>
  )
}
