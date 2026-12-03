'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@scholarbot/ui'

export interface Props {
  /** i18n key for the failure, already mapped from the backend code. */
  readonly errorKey: string | null
  readonly onRetry: () => void
}

/**
 * Error state for the chat panel.
 *
 * Backend text is never shown: the mapped key is translated here, so timeouts and
 * quota failures read as Khmer sentences rather than transport errors. Keys from
 * `lib/errors.ts` are either `errors.codes.*` or `tutor.errors.*`.
 */
export function ChatErrorState({ errorKey, onRetry }: Props) {
  const t = useTranslations()
  const tutor = useTranslations('tutor')

  if (!errorKey) {
    return null
  }

  const message = errorKey.startsWith('errors.codes.')
    ? t(errorKey)
    : errorKey === 'tutor.errors.timeout'
      ? tutor('errors.timeout')
      : tutor('errors.failed')

  return (
    <div
      role="alert"
      className="space-y-2 rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-danger-600"
    >
      <p>{message}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {tutor('send')}
      </Button>
    </div>
  )
}
