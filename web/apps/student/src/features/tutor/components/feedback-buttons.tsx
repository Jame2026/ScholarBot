'use client'

import { useState, useTransition } from 'react'

import { useTranslations } from 'next-intl'

import type { FeedbackRating } from '@scholarbot/api-client'
import { cn, useToast } from '@scholarbot/ui'

import { ThumbDownIcon, ThumbUpIcon } from '@/shared/components/icons'

import { sendFeedbackAction } from '../actions/send-feedback-action'

export interface Props {
  readonly messageId: string
  readonly initialRating: FeedbackRating | null
}

/** "Was this helpful?" thumbs, applied optimistically and rolled back on failure. */
export function FeedbackButtons({ messageId, initialRating }: Props) {
  const t = useTranslations('tutor.feedback')
  const errors = useTranslations('errors.codes')
  const { toast } = useToast()
  const [rating, setRating] = useState<FeedbackRating | null>(initialRating)
  const [isPending, startTransition] = useTransition()

  const submit = (next: FeedbackRating) => {
    const previous = rating
    setRating(next)
    startTransition(async () => {
      const result = await sendFeedbackAction(messageId, next)
      if (!result.ok) {
        setRating(previous)
        toast({ title: errors('unknown'), variant: 'danger' })
        return
      }
      toast({ title: t('thanks'), variant: 'success', duration: 2000 })
    })
  }

  const buttonClass = (active: boolean) =>
    cn(
      'inline-flex size-11 items-center justify-center rounded-full text-foreground-muted hover:bg-surface-muted disabled:opacity-60',
      active && 'bg-brand-100 text-brand-700',
    )

  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2">
      <span className="text-sm text-foreground-muted">{t('question')}</span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label={t('helpful')}
          aria-pressed={rating === 'up'}
          disabled={isPending}
          onClick={() => submit('up')}
          className={buttonClass(rating === 'up')}
        >
          <ThumbUpIcon size={20} />
        </button>
        <button
          type="button"
          aria-label={t('notHelpful')}
          aria-pressed={rating === 'down'}
          disabled={isPending}
          onClick={() => submit('down')}
          className={buttonClass(rating === 'down')}
        >
          <ThumbDownIcon size={20} />
        </button>
      </span>
    </div>
  )
}
