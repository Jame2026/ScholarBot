import { notFound } from 'next/navigation'
import { connection } from 'next/server'

import { MINIAPP_BASE_PATH } from '@/shared/constants/routes'
import { MiniAppProviders } from '@/providers/miniapp-providers'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'

interface TelegramLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/**
 * Mini App shell layout (the `(miniapp)/tg` route group).
 *
 * Mounts the Telegram provider and the client-only SDK bridge. The layout itself stays a
 * Server Component; `MiniAppProviders` is the single client boundary, so the rest of
 * the Mini App screens stay server-renderable and the SDK chunk is only fetched inside
 * the Telegram WebView (§8).
 */
export default async function TelegramLayout({ children, params }: TelegramLayoutProps) {
  // Rendered per request so the CSP nonce reaches the scripts; a static page could not hydrate.
  await connection()
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  enableLocale(raw)

  return (
    <div data-miniapp-base-path={MINIAPP_BASE_PATH}>
      <MiniAppProviders>{children}</MiniAppProviders>
    </div>
  )
}
