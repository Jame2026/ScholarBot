import { redirect } from 'next/navigation'

import { QueryProvider } from '@/providers/query-provider'
import { enableLocale } from '@/server/i18n'
import { getMe } from '@/server/session'
import { AppShell } from '@/widgets/app-shell'

interface AppLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/**
 * Authenticated student route group.
 *
 * Thin by design (§3): resolve the locale, run the session gate, compose the `app-shell`
 * widget. The gate here is a UX guard — the proxy already redirects anonymous visitors
 * — and every backend call still carries the student's own token, so the backend remains
 * the authority. `QueryProvider` mounts at this level because only these screens need
 * TanStack Query; the public site stays free of it.
 */
export default async function AppLayout({ children, params }: AppLayoutProps) {
  const { locale: raw } = await params
  const locale = enableLocale(raw)

  const me = await getMe()

  if (!me) {
    redirect(`/${locale}/login?authRequired=1`)
  }

  return (
    <QueryProvider>
      <AppShell locale={locale}>{children}</AppShell>
    </QueryProvider>
  )
}
