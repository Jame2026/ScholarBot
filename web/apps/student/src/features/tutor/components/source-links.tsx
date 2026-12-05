'use client'

import { useTranslations } from 'next-intl'

import type { TutorSource } from '@scholarbot/api-client'

import { AppLink as Link } from '@/shared/components/app-link'

export interface Props {
  readonly locale: string
  readonly sources: readonly TutorSource[]
}

/**
 * Source citations for an answer.
 *
 * Every link points at a lesson the answer was grounded in, so a student can read the
 * underlying content instead of trusting the model (§9.2). Titles are shown in the
 * current locale with a Khmer fallback.
 *
 * Client-side because it renders inside the streaming chat bubble: a Server Component
 * cannot be awaited from a `'use client'` parent. The href is the lessons browser with
 * `?lesson=<id>` — the canonical reader URL also carries subject and chapter, which a
 * tutor source does not know, so the browser route resolves the lesson and redirects.
 */
export function SourceLinks({ locale, sources }: Props) {
  const t = useTranslations('tutor')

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
              href={`/${locale}/lessons?lesson=${encodeURIComponent(source.lesson_id)}`}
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
