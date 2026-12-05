'use client'

import { RouteError } from '@/shared/components/route-error'

/**
 * Error boundary for the whole `[locale]` segment.
 *
 * A failure in a route group without its own boundary (or in the locale layout itself)
 * lands here. It sits under `NextIntlClientProvider`, so copy is localized, and the
 * centered layout fills the page because the failing subtree may have no chrome.
 */
export default function LocaleError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} layout="centered" />
}
