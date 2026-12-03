import { notFound } from 'next/navigation'

import { LegalSections } from '@/features/public-site'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

/** Ordered section keys resolved from `legal.privacy` in the catalogs. */
const SECTION_KEYS = [
  'collect',
  'use',
  'questions',
  'share',
  'retention',
  'rights',
  'children',
  'security',
  'contact',
] as const

interface PrivacyPageProps {
  readonly params: Promise<{ locale: string }>
}

/**
 * Privacy policy (static, one page per locale).
 *
 * The copy is catalog-driven: students are likely minors, so the policy text is
 * reviewed like product copy (CONVENTIONS.md §13).
 */
export default async function PrivacyPage({ params }: PrivacyPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)

  return <LegalSections locale={locale} namespace="privacy" sectionKeys={SECTION_KEYS} />
}
