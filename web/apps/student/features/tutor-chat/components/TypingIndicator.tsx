'use client'

import { useTranslations } from 'next-intl'

import { Spinner } from '@scholarbot/ui'

/**
 * Typing indicator shown while the answer streams.
 *
 * Telegram users are used to a typing state; keeping it here makes the slower
 * answer round trip feel intentional rather than broken.
 */
export function TypingIndicator() {
  const t = useTranslations('tutor')

  return (
    <div className="flex items-center gap-2 text-sm text-foreground-muted" role="status">
      <Spinner size="sm" label={t('thinking')} />
      <span>{t('thinking')}</span>
    </div>
  )
}
