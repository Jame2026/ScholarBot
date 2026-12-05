'use client'

import { RouteError } from '@/shared/components/route-error'

/**
 * Error boundary for the authenticated app segment (§10).
 *
 * Sits under `NextIntlClientProvider`, so the shared body localizes the message. The
 * digest is a support reference only — backend text never reaches the student.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} />
}
