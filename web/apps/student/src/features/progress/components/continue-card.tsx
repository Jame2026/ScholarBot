import { getTranslations } from 'next-intl/server'

import type { ContinueLesson } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatNumber } from '@scholarbot/utils'

import { AppLink as Link } from '@/shared/components/app-link'
import { BookIcon } from '@/shared/components/icons'

import { lessonPath } from '../lib/progress-helpers'

export interface Props {
  readonly locale: Locale
  readonly lesson: ContinueLesson
  readonly subjectName: string
  /** Completion of the lesson's subject, 0–100. */
  readonly percent: number
}

/** "Continue reading" card for the newest opened, unfinished lesson. */
export async function ContinueCard({ locale, lesson, subjectName, percent }: Props) {
  const t = await getTranslations('lessons')
  const percentLabel = `${formatNumber(percent, locale)}%`

  return (
    <section
      aria-label={t('reader.continueReading')}
      className="space-y-4 rounded-3xl border border-border bg-brand-50 p-5 sm:p-6"
    >
      <span className="inline-flex items-center gap-1.5 rounded-full bg-success-container px-3 py-1 text-xs font-medium text-success-600">
        <span aria-hidden className="size-1.5 rounded-full bg-success-500" />
        {t('library.reading', { percent: percentLabel })}
      </span>
      <div className="space-y-1">
        <h2 className="text-xl font-semibold leading-relaxed">{lesson.title_km}</h2>
        <p className="text-sm text-foreground-muted">
          {[subjectName, t('reader.lessonNumber', { number: formatNumber(lesson.number, locale) })]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={subjectName}
        className="h-2 overflow-hidden rounded-full bg-brand-100"
      >
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
      </div>
      <div className="flex justify-end">
        <Link
          href={lessonPath(locale, lesson)}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <BookIcon size={18} />
          {t('library.continue')}
        </Link>
      </div>
    </section>
  )
}
