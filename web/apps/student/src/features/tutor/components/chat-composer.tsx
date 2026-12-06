'use client'

import { useState } from 'react'

import { useTranslations } from 'next-intl'

import { SendIcon } from '@/shared/components/icons'

import { askTutorSchema } from '../schemas/ask-tutor-schema'

export interface Props {
  readonly disabled: boolean
  readonly sending: boolean
  readonly initialQuestion?: string
  readonly onSubmit: (question: string) => void
}

/** Question input with a round send button. */
export function ChatComposer({ disabled, sending, initialQuestion = '', onSubmit }: Props) {
  const t = useTranslations('tutor')
  const [question, setQuestion] = useState(initialQuestion)
  const [invalid, setInvalid] = useState(false)

  const submit = () => {
    const result = askTutorSchema.safeParse({ question })
    if (!result.success) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setQuestion('')
    onSubmit(result.data.question)
  }

  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div className="flex items-end gap-2">
        <label htmlFor="tutor-question" className="sr-only">
          {t('inputLabel')}
        </label>
        <textarea
          id="tutor-question"
          name="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit()
            }
          }}
          placeholder={t('inputPlaceholder')}
          rows={1}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className="max-h-40 min-h-12 flex-1 resize-none rounded-3xl border border-border bg-surface-muted px-5 py-3 text-base leading-relaxed text-foreground placeholder:text-foreground-muted focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-60"
        />
        <button
          type="submit"
          aria-label={sending ? t('sending') : t('send')}
          disabled={disabled}
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60"
        >
          <SendIcon size={20} />
        </button>
      </div>
      {invalid ? (
        <p role="alert" className="px-2 text-sm text-danger-600">
          {t('errors.empty')}
        </p>
      ) : null}
    </form>
  )
}
