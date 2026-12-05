'use client'

import { useEffect } from 'react'

import { defaultLocale } from '@scholarbot/i18n'
import { Button } from '@scholarbot/ui'

import { errorDigest } from '@/shared/lib/errors'
import { lookupMessage } from '@/shared/lib/message-lookup'

/**
 * Root error boundary.
 *
 * It sits above `NextIntlClientProvider`, so copy is read straight from the shared
 * catalog through `lookupMessage` instead of the React context — the failing subtree's
 * locale is unknown, so the shell locale is used. The digest is an opaque support
 * reference that matches the server log line; raw backend text never reaches the
 * student (§10).
 */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Monitoring hook point: the digest matches the server log line.
    console.error('Student app root error', error)
  }, [error])

  const locale = defaultLocale
  const digest = errorDigest(error)

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold">{lookupMessage('errors.boundary.title', locale)}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">
          {lookupMessage('errors.boundary.description', locale)}
        </p>
        <Button variant="primary" size="md" fullWidth onClick={() => retry()}>
          {lookupMessage('errors.boundary.retry', locale)}
        </Button>
        {digest ? <p className="text-xs text-foreground-muted">{digest}</p> : null}
      </div>
    </main>
  )
}
