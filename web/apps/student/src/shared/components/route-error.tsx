'use client'

import { useEffect } from 'react'

import { useTranslations } from 'next-intl'

import { Button } from '@scholarbot/ui'

import { errorDebugMessage, errorDigest } from '@/shared/lib/errors'

export interface Props {
  /** Next.js passes the thrown value; it is never rendered raw. */
  readonly error: unknown
  /** Next.js 16's error-boundary retry callback. */
  readonly retry: () => void
  /** `compact` fits the Mini App viewport; `centered` fills a full page. */
  readonly layout?: 'compact' | 'centered'
}

/**
 * Shared error-boundary body for every route segment (FRONTEND_ARCHITECTURE.md §10).
 *
 * Route `error.tsx` files stay thin and pass their `error`/`retry` through, so the copy,
 * the monitoring hook point, the digest reference and the retry affordance are defined
 * once. Backend text never reaches the student: the log gets the mapped debug message
 * (code + backend message) while the student only sees the opaque Next.js digest, which
 * matches the server log line as a support reference.
 */
export function RouteError({ error, retry, layout = 'compact' }: Props) {
  const t = useTranslations('errors.boundary')

  useEffect(() => {
    console.error('Student app route error', errorDebugMessage(error), error)
  }, [error])

  const digest = errorDigest(error)
  const centered = layout === 'centered'

  return (
    <div
      className={
        centered
          ? 'flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center'
          : 'flex flex-col items-center gap-3 py-10 text-center'
      }
    >
      <h1 className="text-lg font-semibold leading-relaxed">{t('title')}</h1>
      <p className="max-w-prose text-sm leading-relaxed text-foreground-muted">
        {t('description')}
      </p>
      <Button variant="primary" size="md" fullWidth={!centered} onClick={() => retry()}>
        {t('retry')}
      </Button>
      {digest ? <p className="text-xs text-foreground-muted">{digest}</p> : null}
    </div>
  )
}
