'use client'

import { useTranslations } from 'next-intl'

import { cn, Markdown } from '@scholarbot/ui'

import { FeedbackButtons } from './feedback-buttons'
import { SourceLinks } from './source-links'
import type { ChatMessage } from '../types'

export interface Props {
  readonly message: ChatMessage
  readonly locale: string
}

/**
 * One chat bubble.
 *
 * Assistant content is model output, therefore untrusted: it is rendered only
 * through the sanitized `Markdown` component (no raw HTML). Links inside the
 * answer are not made clickable by us — the source list is the trusted surface.
 */
export function MessageBubble({ message, locale }: Props) {
  const t = useTranslations('tutor')
  const isStudent = message.role === 'user'

  return (
    <article
      data-role={message.role}
      className={cn('flex w-full flex-col', isStudent ? 'items-end' : 'items-start')}
    >
      <div
        className={cn(
          'max-w-[92%] rounded-2xl px-4 py-3 text-base leading-relaxed',
          isStudent
            ? 'bg-brand-600 text-white'
            : 'border border-border bg-surface text-foreground',
        )}
      >
        {isStudent ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <>
            {message.content.length > 0 ? (
              <Markdown className="space-y-3">{message.content}</Markdown>
            ) : null}
            {message.streaming && message.content.length === 0 ? (
              <span className="text-sm text-foreground-muted">{t('thinking')}</span>
            ) : null}
            {message.errorKey ? (
              <p role="alert" className="mt-2 text-sm text-danger-600">
                {t('errors.failed')}
              </p>
            ) : null}
          </>
        )}
      </div>

      {!isStudent && !message.streaming ? (
        <>
          <SourceLinks locale={locale} sources={message.sources} />
          {message.messageId ? (
            <FeedbackButtons messageId={message.messageId} initialRating={message.feedback} />
          ) : null}
        </>
      ) : null}
    </article>
  )
}
