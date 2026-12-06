'use client'

import { useTranslations } from 'next-intl'

import { useTutorChat } from '../hooks/use-tutor-chat'
import type { TutorQuota } from '../types'
import { ChatComposer } from './chat-composer'
import { ChatErrorState } from './chat-error-state'
import { MessageList } from './message-list'
import { QuotaBanner } from './quota-banner'
import { TypingIndicator } from './typing-indicator'

export interface Props {
  readonly locale: string
  readonly quota: TutorQuota
  /** Scopes questions to a subject (e.g. when asked from a lesson). */
  readonly subjectId?: string
  /** Prefills the composer, e.g. with an exercise from the reader. */
  readonly initialQuestion?: string
}

/** The AI tutor screen: quota, conversation, and composer. */
export function TutorChatPanel({ locale, quota, subjectId, initialQuestion }: Props) {
  const t = useTranslations('tutor')
  const chat = useTutorChat({ initialQuota: quota })
  const lastQuestion = chat.messages.findLast((message) => message.role === 'user')

  return (
    <div className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col gap-4">
      <h1 className="sr-only">{t('title')}</h1>
      <QuotaBanner locale={locale} quota={chat.quota} />

      <div className="flex-1 space-y-4 pb-2">
        <MessageList messages={chat.messages} locale={locale} />
        {chat.status === 'streaming' ? <TypingIndicator /> : null}
        <ChatErrorState
          errorKey={chat.errorKey}
          onRetry={() => {
            chat.clearError()
            if (lastQuestion) {
              void chat.send({ question: lastQuestion.content, subjectId })
            }
          }}
        />
      </div>

      <div className="sticky bottom-24 z-10 -mx-4 bg-surface/95 px-4 py-2 backdrop-blur md:bottom-0">
        <ChatComposer
          disabled={!chat.canAsk}
          sending={chat.status === 'streaming'}
          initialQuestion={initialQuestion}
          onSubmit={(question) => {
            void chat.send({ question, subjectId })
          }}
        />
        <p className="mt-1 px-2 text-xs text-foreground-muted">{t('disclaimer')}</p>
      </div>
    </div>
  )
}
