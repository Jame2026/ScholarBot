import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'

import type { Locale } from '@scholarbot/i18n'
import { EmptyState } from '@scholarbot/ui'
import { formatNumber } from '@scholarbot/utils'

import {
  findLessonRoute,
  getCurriculum,
  getGrades,
  getSubjects,
  type ChapterWithLessons,
  type Subject,
} from '@/features/lessons'
import { defaultSubjectId, lessonPath } from '@/features/progress'
import { getProgress } from '@/features/progress'
import { ContinueCard } from '@/features/progress'
import { enableLocale } from '@/server/i18n'
import { getMe } from '@/server/session'
import { AppLink as Link } from '@/shared/components/app-link'
import { CheckCircleIcon, ChevronRightIcon } from '@/shared/components/icons'
import { isValidLocale } from '@/shared/lib/locale'
import { localizedText } from '@/shared/lib/localized-text'

interface LessonsPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

function firstParam(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value
  return first && first.length > 0 ? first : undefined
}

export default async function LessonsPage({ params, searchParams }: LessonsPageProps) {
  const { locale: raw } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)
  const query = await searchParams
  const t = await getTranslations('lessons')

  const [me, grades, subjects, progress] = await Promise.all([
    getMe(),
    getGrades(),
    getSubjects(),
    getProgress(),
  ])
  const gradeId = me?.grade_id ?? grades[0]?.id ?? null

  const lessonParam = firstParam(query.lesson)
  if (lessonParam && gradeId) {
    const route = await findLessonRoute(gradeId, lessonParam)
    if (route) {
      redirect(
        lessonPath(locale, {
          subject_id: route.subjectId,
          chapter_id: route.chapterId,
          lesson_id: lessonParam,
        }),
      )
    }
  }

  const subjectId = defaultSubjectId(subjects, firstParam(query.subject), progress)
  const curriculum = gradeId && subjectId ? await getCurriculum(gradeId, subjectId) : []
  const lessonCount = curriculum.reduce((sum, entry) => sum + entry.lessons.length, 0)
  const done = new Set(progress?.completed_lesson_ids ?? [])
  const subjectName = (id: string) => {
    const subject = subjects.find((item) => item.id === id)
    return subject ? localizedText(locale, subject.name_km, subject.name_en) : ''
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold leading-relaxed">
          {t('library.greeting', { name: me?.display_name ?? '' })}
        </h1>
        <p className="text-sm leading-relaxed text-foreground-muted">{t('library.subtitle')}</p>
      </header>

      <SubjectChips locale={locale} subjects={subjects} selectedId={subjectId} label={t('subjects')} />

      {progress?.continue ? (
        <ContinueCard
          locale={locale}
          lesson={progress.continue}
          subjectName={subjectName(progress.continue.subject_id)}
          percent={
            progress.subjects.find((row) => row.subject.id === progress.continue?.subject_id)
              ?.percent ?? 0
          }
        />
      ) : null}

      <section aria-labelledby="curriculum-title" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="curriculum-title" className="text-lg font-semibold leading-relaxed">
            {t('library.curriculum')}
          </h2>
          <span className="text-sm text-foreground-muted">
            {t('lessonCount', { count: lessonCount })}
          </span>
        </div>

        {lessonCount === 0 ? (
          <EmptyState title={t('empty.title')} description={t('empty.description')} />
        ) : (
          curriculum.map((entry) => (
            <ChapterLessons
              key={entry.chapter.id}
              locale={locale}
              entry={entry}
              subjectId={subjectId ?? ''}
              done={done}
              chapterLabel={t('library.chapter', {
                number: formatNumber(entry.chapter.number, locale),
              })}
              completedLabel={t('reader.completed')}
            />
          ))
        )}
      </section>
    </div>
  )
}

function SubjectChips({
  locale,
  subjects,
  selectedId,
  label,
}: {
  locale: Locale
  subjects: readonly Subject[]
  selectedId: string | null
  label: string
}) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4">
      <ul className="flex w-max gap-2 pb-1">
        {subjects.map((subject) => {
          const active = subject.id === selectedId
          return (
            <li key={subject.id}>
              <Link
                href={`/${locale}/lessons?subject=${subject.id}`}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'inline-flex min-h-11 items-center rounded-full bg-brand-600 px-5 text-sm font-semibold text-white'
                    : 'inline-flex min-h-11 items-center rounded-full border border-border bg-surface-muted px-5 text-sm text-foreground hover:bg-surface-container'
                }
              >
                {localizedText(locale, subject.name_km, subject.name_en)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function ChapterLessons({
  locale,
  entry,
  subjectId,
  done,
  chapterLabel,
  completedLabel,
}: {
  locale: Locale
  entry: ChapterWithLessons
  subjectId: string
  done: ReadonlySet<string>
  chapterLabel: string
  completedLabel: string
}) {
  if (entry.lessons.length === 0) return null
  const title = localizedText(locale, entry.chapter.title_km, entry.chapter.title_en ?? null)

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-foreground-muted">
        {chapterLabel} · {title}
      </h3>
      <ul className="grid gap-3 lg:grid-cols-2">
        {entry.lessons.map((lesson) => {
          const completed = done.has(lesson.id)
          return (
            <li key={lesson.id}>
              <Link
                href={lessonPath(locale, {
                  subject_id: subjectId,
                  chapter_id: entry.chapter.id,
                  lesson_id: lesson.id,
                })}
                className="flex h-full items-start gap-3 rounded-3xl border border-border bg-surface-raised p-4 hover:bg-surface-muted"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info-container text-sm font-semibold text-on-info-container">
                  {formatNumber(lesson.number, locale)}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block font-semibold leading-relaxed">{lesson.title_km}</span>
                  {lesson.summary_km ? (
                    <span className="line-clamp-2 block text-sm text-foreground-muted">
                      {lesson.summary_km}
                    </span>
                  ) : null}
                  {completed ? (
                    <span className="flex items-center gap-1 text-sm font-medium text-success-600">
                      <CheckCircleIcon size={16} />
                      {completedLabel}
                    </span>
                  ) : null}
                </span>
                <ChevronRightIcon className="mt-1 shrink-0 text-foreground-muted" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
