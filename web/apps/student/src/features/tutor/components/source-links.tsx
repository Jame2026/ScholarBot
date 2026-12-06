'use client'

import { useTranslations } from 'next-intl'

import type { TutorSource } from '@scholarbot/api-client'

import { AppLink as Link } from '@/shared/components/app-link'
import { BookIcon, ExternalIcon } from '@/shared/components/icons'

export interface Props {
  readonly locale: string
  readonly sources: readonly TutorSource[]
}

/** The lessons an answer was grounded in; each opens in the reader. */
export function SourceLinks({ locale, sources }: Props) {
  const t = useTranslations('tutor')
  if (sources.length === 0) {
    return null
  }

  return (
    <ul aria-label={t('sources')} className="mt-3 space-y-2">
      {sources.map((source) => (
        <li key={`${source.lesson_id}-${source.section_id ?? 'top'}`}>
          <Link
            href={`/${locale}/lessons?lesson=${encodeURIComponent(source.lesson_id)}`}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-info-container px-3 py-2 text-sm text-on-info-container hover:underline"
          >
            <BookIcon size={18} className="shrink-0" />
            <span className="min-w-0 flex-1">{t('sourceLabel', { title: source.lesson_title })}</span>
            <ExternalIcon size={16} className="shrink-0" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
