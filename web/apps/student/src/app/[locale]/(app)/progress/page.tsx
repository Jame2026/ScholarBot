import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { EmptyState } from '@scholarbot/ui'
import { formatNumber } from '@scholarbot/utils'

import { publicEnv } from '@/env'
import { ContinueCard } from '@/features/progress'
import { ShareLessonButton } from '@/features/progress'
import { lessonPath, progressTone, type ProgressTone } from '@/features/progress'
import { getProgress } from '@/features/progress'
import { enableLocale } from '@/server/i18n'
import { AppLink as Link } from '@/shared/components/app-link'
import { isValidLocale } from '@/shared/lib/locale'
import { localizedText } from '@/shared/lib/localized-text'

interface ProgressPageProps {
  readonly params: Promise<{ locale: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('lessons.progress')
  return { title: t('title'), robots: { index: false } }
}

const TONE_STYLES: Readonly<Record<ProgressTone, string>> = {
  none: 'bg-surface-container text-foreground-muted',
  low: 'bg-warning-container text-warning-600',
  good: 'bg-success-container text-success-600',
  done: 'bg-success-container text-success-600',
}

export default async function ProgressPage({ params }: ProgressPageProps) {
  const { locale: raw } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)
  const t = await getTranslations('lessons')
  const progress = await getProgress()

  if (!progress) {
    return <EmptyState title={t('progress.title')} description={t('progress.unavailable')} />
  }

  const percentLabel = (value: number) => `${formatNumber(value, locale)}%`
  const next = progress.continue
  const nextSubject = next
    ? progress.subjects.find((row) => row.subject.id === next.subject_id)
    : undefined

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold leading-relaxed">{t('progress.title')}</h1>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-3xl border border-border bg-brand-50 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold leading-relaxed">
                {t('progress.overall', { percent: percentLabel(progress.percent) })}
              </h2>
              <span className="text-sm font-medium text-success-600">
                {t('progress.done', {
                  completed: formatNumber(progress.completed, locale),
                  total: formatNumber(progress.total, locale),
                })}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              aria-label={t('progress.title')}
              className="h-2.5 overflow-hidden rounded-full bg-brand-100"
            >
              <div
                className="h-full rounded-full bg-info-500"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            {next ? (
              <ShareLessonButton
                url={`${publicEnv.NEXT_PUBLIC_APP_URL}${lessonPath(locale, next)}`}
                text={t('progress.shareText', { title: next.title_km })}
                label={t('progress.share')}
              />
            ) : null}
          </section>

          {next ? (
            <ContinueCard
              locale={locale}
              lesson={next}
              subjectName={
                nextSubject
                  ? localizedText(locale, nextSubject.subject.name_km, nextSubject.subject.name_en)
                  : ''
              }
              percent={nextSubject?.percent ?? 0}
            />
          ) : (
            <p className="rounded-3xl border border-dashed border-border-strong p-5 text-sm text-foreground-muted">
              {t('progress.empty')}
            </p>
          )}
        </div>

        <section aria-labelledby="subjects-title" className="space-y-3">
          <h2 id="subjects-title" className="text-lg font-semibold leading-relaxed">
            {t('progress.bySubject')}
          </h2>
          {progress.subjects.length === 0 ? (
            <p className="text-sm text-foreground-muted">{t('empty.description')}</p>
          ) : (
            <ul className="space-y-3">
              {progress.subjects.map((row) => (
                <li key={row.subject.id}>
                  <Link
                    href={`/${locale}/lessons?subject=${row.subject.id}`}
                    className="flex items-center justify-between gap-3 rounded-3xl border border-border bg-surface-raised p-4 hover:bg-surface-muted"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold leading-relaxed">
                        {localizedText(locale, row.subject.name_km, row.subject.name_en)}
                      </span>
                      <span className="block text-sm text-foreground-muted">
                        {t('progress.subjectLessons', {
                          completed: formatNumber(row.completed, locale),
                          total: formatNumber(row.total, locale),
                        })}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${TONE_STYLES[progressTone(row.percent)]}`}
                    >
                      {percentLabel(row.percent)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
