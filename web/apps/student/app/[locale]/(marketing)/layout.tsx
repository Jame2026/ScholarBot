import { SiteFooter, SiteHeader } from '@/features/public-site'
import { enableLocale } from '@/lib/i18n-server'

interface MarketingLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/**
 * Public marketing shell.
 *
 * Static/ISR friendly: no session reads at this level, so landing, pricing and
 * legal pages can be prerendered for SEO in both locales.
 */
export default async function MarketingLayout({ children, params }: MarketingLayoutProps) {
  const { locale: raw } = await params
  const locale = enableLocale(raw)

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader locale={locale} />
      <div className="flex-1">{children}</div>
      <SiteFooter locale={locale} />
    </div>
  )
}
