import { Suspense } from 'react'

import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'

import { EmptyState } from '@scholarbot/ui'
import type { Locale } from '@scholarbot/i18n'

import {
  getChapters,
  getGrades,
  getLessonDetail,
  getLessons,
  getSubjects,
} from '@/features/lessons'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'
import { LessonNav, LessonNavSkeleton } from '@/widgets/lesson-reader'

interface LessonsPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

function firstParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.length > 0) {
    return value
  }

  if (Array.isArray(value) && value.length > 0) {
    return value[0] ?? null
  }

  return null
}

/**
 * Lesson browser: grade → subject → chapter → lesson.
 *
 * The three-step selection is URL state, so each step is a shareable URL that works
 * without JavaScript and can be deep-linked from Telegram. The catalog reads are
 * cacheable (`lessons` tag) and stream behind Suspense, keeping the header instant on a
 * slow connection (§9.1).
 *
 * `?lesson=<id>` canonicalizes a bare lesson id (a tutor source citation or a
 * `startapp=lesson_…` deep link) into the reader URL, which also carries the subject and
 * chapter for the breadcrumb.
 */
export default async function LessonsPage({ params, searchParams }: LessonsPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const query = await searchParams
  const lessonParam = firstParam(query.lesson)

  if (lessonParam) {
    const lesson = await getLessonDetail(lessonParam)

    if (lesson) {
      redirect(
        `/${locale}/lessons/${lesson.subject_id}/${lesson.chapter_id}/${lesson.public_id}`,
      )
    }
  }

  const t = await getTranslations('lessons')

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold leading-relaxed">{t('title')}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">{t('subtitle')}</p>
      </header>

      <Suspense fallback={<LessonNavSkeleton />}>
        <LessonBrowser locale={locale} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/** Streamed curriculum tree: header copy stays in the shell, this part streams. */
async function LessonBrowser({
  locale,
  searchParams,
}: {
  locale: Locale
  searchParams: LessonsPageProps['searchParams']
}) {
  const t = await getTranslations('lessons')
  const query = await searchParams

  const gradeId = firstParam(query.grade)
  const subjectId = firstParam(query.subject)
  const chapterId = firstParam(query.chapter)

  const grades = await getGrades()

  if (grades.length === 0) {
    return <EmptyState title={t('empty.title')} description={t('empty.description')} />
  }

  const subjects = gradeId ? await getSubjects(gradeId) : []
  const chapters = subjectId ? await getChapters(subjectId) : []
  const lessons = chapterId ? await getLessons(chapterId) : []

  const hint =
    gradeId === null
      ? t('selectGrade')
      : subjectId === null
        ? t('selectSubject')
        : chapterId === null
          ? t('selectChapter')
          : null

  return (
    <>
      <LessonNav
        locale={locale}
        grades={grades}
        subjects={subjects}
        chapters={chapters}
        lessons={lessons}
        selectedGradeId={gradeId}
        selectedSubjectId={subjectId}
        selectedChapterId={chapterId}
      />
      {hint ? <p className="text-sm text-foreground-muted">{hint}</p> : null}
    </>
  )
}
