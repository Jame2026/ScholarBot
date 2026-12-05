'use client'

import { useState } from 'react'

import { useTranslations } from 'next-intl'

import { Button, Textarea } from '@scholarbot/ui'

import { askTutorSchema } from '../schemas/ask-tutor-schema'

export interface Props {
  readonly disabled: boolean
  readonly sending: boolean
  readonly onSubmit: (question: string) => void
}

/**
 * Question composer.
 *
 * Validation is shared with the Route Handler (`askTutorSchema`), so the client
 * can only submit what the server would accept. Khmer input is treated as one
 * grapheme string: no word splitting, no uppercase transforms.
 */
export function ChatComposer({ disabled, sending, onSubmit }: Props) {
  const t = useTranslations('tutor')
  const [question, setQuestion] = useState('')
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
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <label htmlFor="tutor-question" className="sr-only">
        {t('inputLabel')}
      </label>
      <Textarea
        id="tutor-question"
        name="question"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        placeholder={t('inputPlaceholder')}
        rows={3}
        invalid={invalid}
        disabled={disabled}
        className="w-full"
      />
      {invalid ? (
        <p role="alert" className="text-sm text-danger-600">
          {t('errors.tooLong')}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        size="md"
        fullWidth
        loading={sending}
        disabled={disabled}
      >
        {t('send')}
      </Button>
    </form>
  )
}
