import { getTranslations } from 'next-intl/server'

import { Badge } from '@scholarbot/ui'
import type { Locale } from '@scholarbot/i18n'

import type { LessonReaderData } from '@/features/lessons'
import { localizedText } from '@/shared/lib/localized-text'
import { AppLink as Link } from '@/shared/components/app-link'

import { LessonReaderBody } from './lesson-reader-body'
import { LessonSections } from './lesson-sections'
import { ReadingProgressBar } from './reading-progress-bar'

export interface Props {
  readonly locale: Locale
  readonly data: LessonReaderData
}

/**
 * The composed lesson reader.
 *
 * A widget because it composes the lessons feature (data) with the reader's own
 * presentation pieces (sections, progress, large-text mode) — §3: routes stay thin and
 * cross-feature composition happens in `widgets/`.
 *
 * Server Component: the lesson arrives cached from the feature's query layer, so only
 * the progress bar and the large-text switch ship JavaScript (§9.1).
 */
export async function LessonReader({ locale, data }: Props) {
  const t = await getTranslations()
  const { lesson, chapter, subject } = data
  const title = localizedText(locale, lesson.title_km, lesson.title_en)

  return (
    <article className="space-y-5">
      <nav aria-label={t('nav.breadcrumb')} className="text-sm text-foreground-muted">
        <Link href={`/${locale}/lessons`} className="hover:underline">
          {t('lessons.reader.backToLessons')}
        </Link>
        {subject ? <span aria-hidden> / </span> : null}
        {subject ? <span>{localizedText(locale, subject.name_km, subject.name_en)}</span> : null}
        {chapter ? <span aria-hidden> / </span> : null}
        {chapter ? <span>{localizedText(locale, chapter.title_km, chapter.title_en)}</span> : null}
      </nav>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold leading-relaxed">{title}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-foreground-muted">
          <Badge variant="neutral">
            {t('lessons.reader.estimatedMinutes', { minutes: lesson.estimated_minutes })}
          </Badge>
        </div>
        <ReadingProgressBar lessonId={lesson.public_id} sectionCount={lesson.sections.length} />
      </header>

      <LessonReaderBody>
        <LessonSections sections={lesson.sections} locale={locale} />
      </LessonReaderBody>
    </article>
  )
}
