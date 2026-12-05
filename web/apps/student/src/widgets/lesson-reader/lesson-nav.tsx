import { getTranslations } from 'next-intl/server'

import type { Chapter, Grade, Lesson, Subject } from '@scholarbot/api-client'
import { cn } from '@scholarbot/ui'
import type { Locale } from '@scholarbot/i18n'

import { AppLink as Link } from '@/shared/components/app-link'
import { localizedText } from '@/shared/lib/localized-text'

export interface Props {
  readonly locale: Locale
  readonly grades: readonly Grade[]
  readonly subjects: readonly Subject[]
  readonly chapters: readonly Chapter[]
  readonly lessons: readonly Lesson[]
  readonly selectedGradeId: string | null
  readonly selectedSubjectId: string | null
  readonly selectedChapterId: string | null
  readonly selectedLessonId?: string
}

interface ChipProps {
  readonly href: string
  readonly active: boolean
  readonly children: React.ReactNode
}

function NavChip({ href, active, children }: ChipProps) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 text-sm leading-snug',
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-border-strong bg-surface text-foreground-muted hover:border-brand-500',
      )}
    >
      {children}
    </Link>
  )
}

/**
 * Grade → subject → chapter → lesson navigation.
 *
 * Server-rendered links, so the whole curriculum tree is crawlable and works without
 * JavaScript. Selection lives in the URL (`?grade=&subject=&chapter=`), which keeps the
 * browser deep-linkable from Telegram and shareable.
 */
export async function LessonNav({
  locale,
  grades,
  subjects,
  chapters,
  lessons,
  selectedGradeId,
  selectedSubjectId,
  selectedChapterId,
  selectedLessonId,
}: Props) {
  const t = await getTranslations('lessons')
  const base = `/${locale}/lessons`

  const query = (parts: ReadonlyArray<readonly [string, string | null]>): string => {
    const params = new URLSearchParams()

    for (const [name, value] of parts) {
      if (value) {
        params.set(name, value)
      }
    }

    const serialized = params.toString()
    return serialized.length > 0 ? `?${serialized}` : ''
  }

  return (
    <nav aria-label={t('title')} className="space-y-5">
      <section>
        <h2 className="mb-2 text-sm font-medium text-foreground-muted">{t('grades')}</h2>
        <div className="flex flex-wrap gap-2">
          {grades.map((grade) => (
            <NavChip
              key={grade.public_id}
              href={`${base}${query([['grade', grade.public_id]])}`}
              active={grade.public_id === selectedGradeId}
            >
              {localizedText(locale, grade.name_km, grade.name_en)}
            </NavChip>
          ))}
        </div>
      </section>

      {subjects.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-medium text-foreground-muted">{t('subjects')}</h2>
          <div className="flex flex-wrap gap-2">
            {subjects.map((subject) => (
              <NavChip
                key={subject.public_id}
                href={`${base}${query([
                  ['grade', selectedGradeId],
                  ['subject', subject.public_id],
                ])}`}
                active={subject.public_id === selectedSubjectId}
              >
                {localizedText(locale, subject.name_km, subject.name_en)}
              </NavChip>
            ))}
          </div>
        </section>
      ) : null}

      {chapters.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-medium text-foreground-muted">{t('chapters')}</h2>
          <ul className="space-y-1">
            {chapters.map((chapter) => (
              <li key={chapter.public_id}>
                <Link
                  href={`${base}${query([
                    ['grade', selectedGradeId],
                    ['subject', selectedSubjectId],
                    ['chapter', chapter.public_id],
                  ])}`}
                  aria-current={chapter.public_id === selectedChapterId ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm',
                    chapter.public_id === selectedChapterId
                      ? 'border-brand-600 bg-brand-50'
                      : 'border-border',
                  )}
                >
                  <span className="line-clamp-2 leading-relaxed">
                    {localizedText(locale, chapter.title_km, chapter.title_en)}
                  </span>
                  <span className="shrink-0 text-xs text-foreground-muted">
                    {t('lessonCount', { count: chapter.lesson_count })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {lessons.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-medium text-foreground-muted">{t('title')}</h2>
          <ul className="space-y-1">
            {lessons.map((lesson) => (
              <li key={lesson.public_id}>
                <Link
                  href={`/${locale}/lessons/${lesson.subject_id}/${lesson.chapter_id}/${lesson.public_id}`}
                  aria-current={lesson.public_id === selectedLessonId ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 flex-col rounded-lg border px-3 py-2',
                    lesson.public_id === selectedLessonId
                      ? 'border-brand-600 bg-brand-50'
                      : 'border-border hover:border-brand-500',
                  )}
                >
                  <span className="line-clamp-2 text-sm leading-relaxed">
                    {localizedText(locale, lesson.title_km, lesson.title_en)}
                  </span>
                  <span className="mt-1 text-xs text-foreground-muted">
                    {t('reader.estimatedMinutes', { minutes: lesson.estimated_minutes })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </nav>
  )
}
