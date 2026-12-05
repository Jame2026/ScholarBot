import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'

import { AppLink as Link } from '@/shared/components/app-link'

import { AppNav } from './app-nav'

export interface Props {
  readonly locale: Locale
  readonly children: React.ReactNode
}

/**
 * Authenticated student shell.
 *
 * The session gate itself lives in the route layout (it must run before any data is
 * fetched), so this widget only composes the chrome: brand link, primary navigation and
 * the main landmark. Server Component — nothing here is interactive, which keeps the
 * shell out of the client bundle for students on the slowest connections (§11).
 */
export async function AppShell({ locale, children }: Props) {
  const t = await getTranslations()

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex min-h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
          <Link href={`/${locale}`} className="text-base font-semibold text-brand-700">
            {t('common.appName')}
          </Link>
          <AppNav locale={locale} />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">{children}</main>
    </div>
  )
}
