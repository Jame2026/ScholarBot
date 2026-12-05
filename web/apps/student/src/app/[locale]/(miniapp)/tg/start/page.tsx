import { notFound } from 'next/navigation'

import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { MiniAppHome, MiniAppShell } from '@/widgets/miniapp-shell'

interface MiniAppStartPageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Mini App entry screen, and the target of the bot's `startapp` deep links.
 *
 * `MiniAppShell` handles theme, safe areas and the Telegram-only banner; `MiniAppHome`
 * performs the deep-link redirect to a lesson, plan or checkout screen when the bot
 * supplied one (§8). It doubles as the browser fallback: outside Telegram there is no
 * `initData`, so the shell shows a note and the sign-in prompt degrades to the bot link.
 */
export default async function MiniAppStartPage({ params }: MiniAppStartPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)

  return (
    <MiniAppShell>
      <MiniAppHome locale={locale} />
    </MiniAppShell>
  )
}
