import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { QueryProvider } from '@/lib/query-provider'
import { getMe } from '@/lib/auth'
import { enableLocale } from '@/lib/i18n-server'
import { Link } from '@/i18n/navigation'

interface AppLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/**
 * Authenticated student shell.
 *
 * The session check here is a UX guard (the proxy already redirects anonymous
 * visitors); every backend call still carries the student's own token and the
 * backend enforces access. `QueryProvider` is mounted at this level because only
 * these screens need TanStack Query.
 */
export default async function AppLayout({ children, params }: AppLayoutProps) {
  const { locale: raw } = await params
  const locale = enableLocale(raw)
  const t = await getTranslations()

  const me = await getMe()

  if (!me) {
    redirect(`/${locale}?authRequired=1`)
  }

  const links: ReadonlyArray<{ href: string; label: string }> = [
    { href: `/${locale}/lessons`, label: t('nav.lessons') },
    { href: `/${locale}/tutor`, label: t('nav.tutor') },
    { href: `/${locale}/subscription`, label: t('nav.subscription') },
    { href: `/${locale}/profile`, label: t('nav.profile') },
  ]

  return (
    <QueryProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur">
          <div className="mx-auto flex min-h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
            <Link href={`/${locale}`} className="text-base font-semibold text-brand-700">
              {t('common.appName')}
            </Link>
            <nav aria-label={t('nav.mainLabel')} className="flex items-center gap-1 overflow-x-auto">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm text-foreground-muted hover:bg-surface-muted dark:hover:bg-surface-raised"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
          {children}
        </main>
      </div>
    </QueryProvider>
  )
}
