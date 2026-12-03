import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { Badge } from '@scholarbot/ui'

import {
  LessonReaderBody,
  LessonSections,
  ReadingProgressBar,
  getLessonReaderData,
  localizedText,
} from '@/features/lesson-reader'
import { Link } from '@/i18n/navigation'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface LessonPageProps {
  readonly params: Promise<{ locale: string; lessonId: string }>
}

/**
 * Lesson reader.
 *
 * Server Component: the lesson is fetched with `revalidate` + tags (`lessons`,
 * `lesson:<id>`) so content is cached, while only the progress bar and the
 * large-text switch are client components. Sections arrive structured and are
 * rendered through the sanitized Markdown component — never as raw HTML.
 */
export default async function LessonPage({ params }: LessonPageProps) {
  const { locale: raw, lessonId } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const reader = await getLessonReaderData(lessonId)

  if (!reader) {
    notFound()
  }

  const t = await getTranslations()
  const { lesson, chapter, subject } = reader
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
