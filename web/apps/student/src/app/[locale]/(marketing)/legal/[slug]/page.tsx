import { notFound } from 'next/navigation'

import { LegalSections } from '@/features/marketing'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'

/** Section keys per legal document, in the order they must render. */
const SECTION_KEYS = {
  terms: [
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
  ],
  privacy: [
    'collect',
    'use',
    'questions',
    'share',
    'retention',
    'rights',
    'children',
    'security',
    'contact',
  ],
} as const

type LegalDocument = keyof typeof SECTION_KEYS

/** Narrows the `[slug]` segment to a document we actually ship. */
function isLegalDocument(value: string): value is LegalDocument {
  return value === 'terms' || value === 'privacy'
}

interface LegalPageProps {
  readonly params: Promise<{ locale: string; slug: string }>
}

/** Both documents are prerendered per locale; an unknown slug is a 404, not a render. */
export const dynamicParams = false

/**
 * Pre-renders `terms` and `privacy` for every locale.
 *
 * The locale segment already enumerates locales; the document slugs are the second
 * dimension, so together they make the whole legal section static (§3: marketing is
 * static/ISR).
 */
export function generateStaticParams(): Array<{ slug: string }> {
  return (Object.keys(SECTION_KEYS) as LegalDocument[]).map((slug) => ({ slug }))
}

/**
 * Legal document (terms or privacy), static per locale.
 *
 * One route for both documents instead of two near-identical files: the slug names the
 * catalog branch and the ordered section keys, so adding a policy is one entry — not a
 * new page. The copy is catalog-driven and reviewed like product copy, because students
 * are likely minors (CONVENTIONS.md §13).
 */
export default async function LegalPage({ params }: LegalPageProps) {
  const { locale: raw, slug } = await params

  if (!isValidLocale(raw) || !isLegalDocument(slug)) {
    notFound()
  }

  const locale = enableLocale(raw)

  return <LegalSections locale={locale} namespace={slug} sectionKeys={SECTION_KEYS[slug]} />
}
