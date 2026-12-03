import { notFound } from 'next/navigation'

import { LegalSections } from '@/features/public-site'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

/** Ordered section keys resolved from `legal.terms` in the catalogs. */
const SECTION_KEYS = [
  'acceptance',
  'eligibility',
  'account',
  'acceptableUse',
  'content',
  'aiDisclaimer',
  'payment',
  'termination',
  'changes',
  'contact',
] as const

interface TermsPageProps {
  readonly params: Promise<{ locale: string }>
}

/** Terms of service (static, one page per locale). */
export default async function TermsPage({ params }: TermsPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)

  return <LegalSections locale={locale} namespace="terms" sectionKeys={SECTION_KEYS} />
}
