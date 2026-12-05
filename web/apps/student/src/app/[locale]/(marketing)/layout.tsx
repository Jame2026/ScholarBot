import { SiteFooter, SiteHeader } from '@/widgets/site-chrome'
import { enableLocale } from '@/server/i18n'

interface MarketingLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/**
 * Public site shell (the `(marketing)` route group).
 *
 * Static/ISR friendly: no session reads at this level, so landing, pricing and legal
 * pages can be prerendered for SEO in both locales. The chrome widget supplies the
 * header/footer; the layout only resolves the locale and composes.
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
