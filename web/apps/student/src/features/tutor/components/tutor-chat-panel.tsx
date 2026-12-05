'use client'

import { useTranslations } from 'next-intl'

import { ChatComposer } from './chat-composer'
import { ChatErrorState } from './chat-error-state'
import { MessageList } from './message-list'
import { QuotaBanner } from './quota-banner'
import { TypingIndicator } from './typing-indicator'
import { useTutorChat } from '../hooks/use-tutor-chat'
import type { TutorQuota } from '../types'

export interface Props {
  readonly locale: string
  readonly quota: TutorQuota
  /** Lesson the student opened the tutor from, if any. */
  readonly lessonId?: string
}

/**
 * The AI tutor screen.
 *
 * The only client-heavy surface besides checkout and the Mini App shell. All
 * streaming, quota and error handling live in `useTutorChat`; this component is
 * composition only.
 */
export function TutorChatPanel({ locale, quota, lessonId }: Props) {
  const t = useTranslations('tutor')
  const chat = useTutorChat({ initialQuota: quota })
  const lastQuestion = chat.messages.findLast((message) => message.role === 'user')

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold leading-relaxed">{t('title')}</h1>
        <p className="text-sm text-foreground-muted">{t('subtitle')}</p>
      </header>

      <QuotaBanner locale={locale} quota={chat.quota} />

      <div className="flex-1 space-y-4 overflow-y-auto pb-2">
        <MessageList messages={chat.messages} locale={locale} />
        {chat.status === 'streaming' ? <TypingIndicator /> : null}
        <ChatErrorState
          errorKey={chat.errorKey}
          onRetry={() => {
            chat.clearError()
            if (lastQuestion) {
              void chat.send({ question: lastQuestion.content, lessonId })
            }
          }}
        />
      </div>

      <ChatComposer
        disabled={!chat.canAsk}
        sending={chat.status === 'streaming'}
        onSubmit={(question) => {
          void chat.send({ question, lessonId })
        }}
      />
    </div>
  )
}
