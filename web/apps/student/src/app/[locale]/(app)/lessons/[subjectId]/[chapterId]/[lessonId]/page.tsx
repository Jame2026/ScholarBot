import { notFound } from 'next/navigation'

import { getLessonReaderData } from '@/features/lessons'
import { getProgress } from '@/features/progress'
import { enableLocale } from '@/server/i18n'
import { getMe } from '@/server/session'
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

export default async function LessonPage({ params }: LessonPageProps) {
  const { locale: raw, subjectId, chapterId, lessonId } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)

  const me = await getMe()
  const [reader, progress] = await Promise.all([
    getLessonReaderData(lessonId, subjectId, me?.grade_id ?? null),
    getProgress(),
  ])
  if (!reader || reader.lesson.chapter_id !== chapterId) {
    notFound()
  }

  const subjectPercent =
    progress?.subjects.find((row) => row.subject.id === subjectId)?.percent ?? null

  return (
    <LessonReader
      locale={locale}
      data={reader}
      subjectPercent={subjectPercent}
      completed={progress?.completed_lesson_ids.includes(reader.lesson.id) ?? false}
    />
  )
}
