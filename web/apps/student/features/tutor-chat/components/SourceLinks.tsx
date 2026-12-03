import { getTranslations } from 'next-intl/server'

import type { TutorSource } from '@scholarbot/api-client'

import { Link } from '@/i18n/navigation'

export interface Props {
  readonly locale: string
  readonly sources: readonly TutorSource[]
}

/**
 * Source citations for an answer.
 *
 * Every link points at a lesson the answer was grounded in, so a student can read
 * the underlying content instead of trusting the model
 * (FRONTEND_ARCHITECTURE.md §9.2). Titles are shown in the current locale with a
 * Khmer fallback.
 */
export async function SourceLinks({ locale, sources }: Props) {
  const t = await getTranslations('tutor')

  if (sources.length === 0) {
    return null
  }

  return (
    <section className="mt-3 w-full rounded-xl border border-border bg-surface-muted p-3">
      <h4 className="mb-2 text-xs font-medium text-foreground-muted">{t('sources')}</h4>
      <ul className="space-y-1">
        {sources.map((source) => (
          <li key={`${source.lesson_id}-${source.section_id ?? 'top'}`}>
            <Link
              href={`/${locale}/lessons/${source.lesson_id}`}
              className="inline-flex min-h-9 items-center text-sm text-brand-700 underline decoration-brand-300 underline-offset-2 hover:decoration-brand-600"
            >
              {locale === 'en' && source.lesson_title_en
                ? source.lesson_title_en
                : source.lesson_title_km}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
