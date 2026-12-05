'use client'

import { RouteError } from '@/shared/components/route-error'

/**
 * Error boundary for the `(auth)` route group.
 *
 * It sits under `NextIntlClientProvider`, so the shared body localizes the copy; the
 * centered layout fills the page because no app shell wraps it.
 */
export default function AuthError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} layout="centered" />
}
