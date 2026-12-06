import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'
import { formatNumber } from '@scholarbot/utils'

import type { LessonReaderData, SiblingLesson } from '@/features/lessons'
import { lessonPath } from '@/features/progress'
import { AppLink as Link } from '@/shared/components/app-link'
import { ArrowLeftIcon, ChevronRightIcon } from '@/shared/components/icons'
import { localizedText } from '@/shared/lib/localized-text'

import { LessonProgressControls } from '@/features/progress'
import { LessonReaderBody } from './lesson-reader-body'
import { LessonSections } from './lesson-sections'
import { ReadingProgressBar } from './reading-progress-bar'
import { TextSizeButton } from './text-size-button'

export interface Props {
  readonly locale: Locale
  readonly data: LessonReaderData
  readonly subjectPercent: number | null
  readonly completed: boolean
}

/** The lesson reader: toolbar, reading progress, numbered sections, done + neighbours. */
export async function LessonReader({ locale, data, subjectPercent, completed }: Props) {
  const t = await getTranslations()
  const { lesson, subject } = data
  const subjectName = subject ? localizedText(locale, subject.name_km, subject.name_en) : null
  const subjectId = subject?.id ?? ''
  const meta = [
    subjectName,
    t('lessons.reader.lessonNumber', { number: formatNumber(lesson.number, locale) }),
    subjectPercent === null ? null : `${formatNumber(subjectPercent, locale)}%`,
  ].filter(Boolean)

  const siblingHref = (sibling: SiblingLesson) =>
    lessonPath(locale, { subject_id: subjectId, chapter_id: sibling.chapterId, lesson_id: sibling.lesson.id })
  const askTutorHref = (question: string) =>
    `/${locale}/tutor?${new URLSearchParams({ q: question.slice(0, 500), subject: subjectId }).toString()}`

  return (
    <article className="mx-auto w-full max-w-3xl space-y-5">
      <header className="flex items-center gap-3">
        <Link
          href={`/${locale}/lessons${subjectId ? `?subject=${subjectId}` : ''}`}
          aria-label={t('lessons.reader.backToLessons')}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-foreground hover:bg-surface-container"
        >
          <ArrowLeftIcon />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold leading-relaxed sm:text-2xl">{lesson.title_km}</h1>
          <p className="text-sm text-foreground-muted">{meta.join(' · ')}</p>
        </div>
        <TextSizeButton />
      </header>

      <div className="sticky top-14 z-10 -mx-4 bg-surface/95 px-4 py-2 backdrop-blur md:top-16">
        <ReadingProgressBar lessonId={lesson.id} sectionCount={lesson.sections.length} />
      </div>

      {lesson.summary_km ? (
        <p className="text-base leading-relaxed text-foreground-muted">{lesson.summary_km}</p>
      ) : null}

      <LessonReaderBody>
        <LessonSections sections={lesson.sections} locale={locale} askTutorHref={askTutorHref} />
      </LessonReaderBody>

      <LessonProgressControls lessonId={lesson.id} completed={completed} />

      <nav aria-label={t('nav.breadcrumb')} className="grid gap-3 sm:grid-cols-2">
        {data.previous ? (
          <Link
            href={siblingHref(data.previous)}
            className="rounded-2xl border border-border bg-surface-raised p-4 hover:bg-surface-muted"
          >
            <span className="block text-xs text-foreground-muted">{t('lessons.reader.previousLesson')}</span>
            <span className="line-clamp-2 font-medium">{data.previous.lesson.title_km}</span>
          </Link>
        ) : (
          <span aria-hidden className="hidden sm:block" />
        )}
        {data.next ? (
          <Link
            href={siblingHref(data.next)}
            className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface-raised p-4 text-end hover:bg-surface-muted"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-foreground-muted">{t('lessons.reader.nextLesson')}</span>
              <span className="line-clamp-2 font-medium">{data.next.lesson.title_km}</span>
            </span>
            <ChevronRightIcon className="shrink-0" />
          </Link>
        ) : null}
      </nav>
    </article>
  )
}
