import { Suspense } from 'react'

import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { EmptyState } from '@scholarbot/ui'
import type { Locale } from '@scholarbot/i18n'

import {
  LessonNav,
  LessonNavSkeleton,
  getChapters,
  getGrades,
  getLessons,
  getSubjects,
} from '@/features/lesson-reader'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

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
 * Lesson browser.
 *
 * Grade → subject → chapter → lesson navigation is driven by URL state, so each
 * step is a shareable, Telegram-deep-linkable URL that works without JavaScript.
 * The catalog reads are cacheable (`lessons` tag) and stream behind Suspense.
 */
export default async function LessonsPage({ params, searchParams }: LessonsPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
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
