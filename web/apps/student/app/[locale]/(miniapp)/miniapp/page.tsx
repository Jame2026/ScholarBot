import { notFound } from 'next/navigation'

import { MiniAppHome, MiniAppShell } from '@/features/miniapp'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface MiniAppPageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Mini App entry screen.
 *
 * `MiniAppShell` handles theme, safe areas and the Telegram-only banner;
 * `MiniAppHome` performs the `startapp` deep-link redirect to a lesson, plan or
 * checkout screen when the bot supplied one.
 */
export default async function MiniAppPage({ params }: MiniAppPageProps) {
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
