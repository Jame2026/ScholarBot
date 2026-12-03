import { notFound } from 'next/navigation'

import { MiniAppProviders } from '@/features/miniapp'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface MiniAppLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/**
 * Mini App shell layout.
 *
 * Mounts the Telegram provider and the client-only SDK bridge. The layout itself
 * stays a Server Component; `MiniAppProviders` is the single client boundary so
 * the rest of the Mini App screens can still be server-rendered.
 */
export default async function MiniAppLayout({ children, params }: MiniAppLayoutProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  enableLocale(raw)

  return <MiniAppProviders>{children}</MiniAppProviders>
}
