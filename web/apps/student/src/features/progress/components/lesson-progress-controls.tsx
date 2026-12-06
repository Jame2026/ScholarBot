'use client'

import { useEffect, useState, useTransition } from 'react'

import { useTranslations } from 'next-intl'

import { completeLessonAction, openLessonAction } from '../actions/lesson-progress-actions'
import { CheckCircleIcon } from '@/shared/components/icons'

export interface Props {
  readonly lessonId: string
  readonly completed: boolean
}

/** Records the lesson as opened, and lets the student mark it done. */
export function LessonProgressControls({ lessonId, completed }: Props) {
  const t = useTranslations('lessons.reader')
  const [done, setDone] = useState(completed)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    void openLessonAction(lessonId)
  }, [lessonId])

  const markDone = () => {
    setFailed(false)
    startTransition(async () => {
      const result = await completeLessonAction(lessonId)
      if (result.ok) setDone(true)
      else setFailed(true)
    })
  }

  if (done) {
    return (
      <p
        role="status"
        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-success-container px-5 text-sm font-semibold text-success-600"
      >
        <CheckCircleIcon size={18} />
        {t('finished')}
      </p>
    )
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={markDone}
        disabled={pending}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-brand-600 px-5 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
      >
        <CheckCircleIcon size={18} />
        {pending ? t('saving') : t('markComplete')}
      </button>
      {failed ? (
        <p role="alert" className="text-center text-sm text-danger-600">
          {t('markFailed')}
        </p>
      ) : null}
    </div>
  )
}
