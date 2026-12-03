'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@scholarbot/ui'

import { errorDigest } from '@/lib/errors'

/**
 * Error boundary for the authenticated app segment.
 *
 * Sits under `NextIntlClientProvider`, so it localizes the message. The digest is
 * a support reference only — backend text never reaches the student.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('errors.boundary')
  const digest = errorDigest(error)

  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <h1 className="text-lg font-semibold">{t('title')}</h1>
      <p className="max-w-prose text-sm leading-relaxed text-foreground-muted">{t('description')}</p>
      <Button variant="primary" size="md" onClick={() => retry()}>
        {t('retry')}
      </Button>
      {digest ? <p className="text-xs text-foreground-muted">{digest}</p> : null}
    </div>
  )
}
