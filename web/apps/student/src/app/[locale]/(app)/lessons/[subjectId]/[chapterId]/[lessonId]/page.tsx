import { notFound } from 'next/navigation'

import { getLessonReaderData } from '@/features/lessons'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { LessonReader } from '@/widgets/lesson-reader'

interface LessonPageProps {
  readonly params: Promise<{
    locale: string
    subjectId: string
    chapterId: string
    lessonId: string
  }>
}

/**
 * Lesson reader.
 *
 * Server Component: the lesson is fetched with `revalidate` + tags (`lessons`,
 * `lesson:<id>`) so content is cached, and the composed `lesson-reader` widget is the
 * only thing between the route and the features. The `subjectId`/`chapterId` segments
 * make the URL self-describing (breadcrumbs without a lookup round trip) and are
 * validated against the lesson payload so a hand-edited URL 404s instead of rendering
 * the wrong breadcrumb.
 */
export default async function LessonPage({ params }: LessonPageProps) {
  const { locale: raw, subjectId, chapterId, lessonId } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const reader = await getLessonReaderData(lessonId)

  if (!reader) {
    notFound()
  }

  const { lesson } = reader

  if (lesson.subject_id !== subjectId || lesson.chapter_id !== chapterId) {
    notFound()
  }

  return <LessonReader locale={locale} data={reader} />
}
