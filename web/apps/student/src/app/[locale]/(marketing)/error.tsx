'use client'

import { RouteError } from '@/shared/components/route-error'

/**
 * Error boundary for the public site.
 *
 * Marketing pages are prerendered, so a failure here is usually a data or build issue;
 * the visitor still gets friendly Khmer copy and a retry, never a stack trace. The
 * centered layout fills the page because there is no app shell around it.
 */
export default function MarketingError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  return <RouteError error={error} retry={retry} layout="centered" />
}
