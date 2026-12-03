'use client'

import { useTranslations } from 'next-intl'

import { useReadingProgress } from '../hooks/useReadingProgress'
import { progressPercent } from '../types'

export interface Props {
  readonly lessonId: string
  readonly sectionCount: number
}

/**
 * Small progress indicator for the reader.
 *
 * Progress is local (localStorage) and never blocks the student: a storage
 * failure simply means the bar starts at zero next visit.
 */
export function ReadingProgressBar({ lessonId, sectionCount }: Props) {
  const t = useTranslations('lessons.reader')
  const { progress } = useReadingProgress(lessonId, sectionCount)
  const percent = progressPercent(progress)

  return (
    <div className="space-y-1" aria-live="polite">
      <div className="flex items-center justify-between text-xs text-foreground-muted">
        <span>{progress.completed ? t('completed') : t('progress')}</span>
        <span>{percent}%</span>
      </div>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-border"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={t('progress')}
      >
        <div
          className="h-full rounded-full bg-brand-600 transition-[width] duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
