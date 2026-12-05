'use client'

import { useState, useTransition } from 'react'

import { useTranslations } from 'next-intl'

import { IconButton, useToast } from '@scholarbot/ui'

import { sendFeedbackAction } from '../actions/send-feedback-action'

export interface Props {
  readonly messageId: string
  readonly initialRating: 1 | -1 | null
}

/**
 * Per-answer thumbs feedback.
 *
 * Optimistic: the button state flips immediately and rolls back if the Server
 * Action reports a failure. Feedback is optional, so a failure never blocks the
 * conversation — the toast just says it did not save.
 */
export function FeedbackButtons({ messageId, initialRating }: Props) {
  const t = useTranslations('tutor.feedback')
  const errors = useTranslations('errors.codes')
  const { toast } = useToast()
  const [rating, setRating] = useState<1 | -1 | null>(initialRating)
  const [isPending, startTransition] = useTransition()

  const submit = (next: 1 | -1) => {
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

  return (
    <div className="mt-2 flex items-center gap-1">
      <IconButton
        label={t('helpful')}
        size="sm"
        variant={rating === 1 ? 'secondary' : 'ghost'}
        disabled={isPending}
        onClick={() => submit(1)}
      >
        <span aria-hidden>👍</span>
      </IconButton>
      <IconButton
        label={t('notHelpful')}
        size="sm"
        variant={rating === -1 ? 'secondary' : 'ghost'}
        disabled={isPending}
        onClick={() => submit(-1)}
      >
        <span aria-hidden>👎</span>
      </IconButton>
    </div>
  )
}
