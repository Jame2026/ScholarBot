'use client'

import { useTranslations } from 'next-intl'

import { EmptyState } from '@scholarbot/ui'

import { MessageBubble } from './message-bubble'
import type { ChatMessage } from '../types'

export interface Props {
  readonly messages: readonly ChatMessage[]
  readonly locale: string
}

/**
 * Message list.
 *
 * `aria-live="polite"` announces streamed answers to screen readers without
 * interrupting the student mid-typing; Khmer screen-reader labels come from the
 * catalog.
 */
export function MessageList({ messages, locale }: Props) {
  const t = useTranslations('tutor')

  if (messages.length === 0) {
    return <EmptyState title={t('empty.title')} description={t('empty.description')} />
  }

  return (
    <div
      className="flex flex-col gap-4"
      role="log"
      aria-live="polite"
      aria-relevant="additions text"
      aria-label={t('history')}
    >
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} locale={locale} />
      ))}
    </div>
  )
}
