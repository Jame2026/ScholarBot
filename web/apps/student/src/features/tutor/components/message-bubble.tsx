'use client'

import { useFormatter, useTranslations } from 'next-intl'

import { cn, Markdown } from '@scholarbot/ui'

import { TutorIcon } from '@/shared/components/icons'

import type { ChatMessage } from '../types'
import { FeedbackButtons } from './feedback-buttons'
import { SourceLinks } from './source-links'

export interface Props {
  readonly message: ChatMessage
  readonly locale: string
}

/** A student question or a tutor answer with its sources and feedback. */
export function MessageBubble({ message, locale }: Props) {
  const t = useTranslations('tutor')
  const format = useFormatter()

  if (message.role === 'user') {
    return (
      <article data-role="user" className="flex justify-end">
        <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-brand-600 px-4 py-3 text-white">
          <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
          <p className="mt-1 text-end text-xs text-white/80">
            {format.dateTime(new Date(message.sentAt), { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </article>
    )
  }

  return (
    <article
      data-role="assistant"
      className="w-full rounded-3xl border border-border bg-surface-raised p-4 sm:p-5"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold">
          <span className="flex size-8 items-center justify-center rounded-full bg-tertiary text-white">
            <TutorIcon size={18} />
          </span>
          {t('tutorName')}
        </span>
        {message.sources.length > 0 ? (
          <span className="rounded-full bg-success-container px-3 py-1 text-xs font-medium text-success-600">
            {t('fromLessons')}
          </span>
        ) : null}
      </header>

      {message.content.length > 0 ? (
        <Markdown className="space-y-3 text-base leading-relaxed">{message.content}</Markdown>
      ) : null}
      {message.streaming && message.content.length === 0 ? (
        <p className="text-sm text-foreground-muted">{t('thinking')}</p>
      ) : null}
      {message.errorKey ? (
        <p role="alert" className={cn('text-sm text-danger-600', message.content && 'mt-2')}>
          {t('errors.failed')}
        </p>
      ) : null}

      {!message.streaming ? <SourceLinks locale={locale} sources={message.sources} /> : null}
      {!message.streaming && message.messageId ? (
        <FeedbackButtons messageId={message.messageId} initialRating={message.feedback} />
      ) : null}
    </article>
  )
}
