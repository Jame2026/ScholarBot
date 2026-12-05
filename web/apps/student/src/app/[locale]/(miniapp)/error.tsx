'use client'

import { RouteError } from '@/shared/components/route-error'

/**
 * Error boundary for the Mini App (§10).
 *
 * Telegram WebViews are small and unforgiving: a failure must stay inside the screen,
 * keep the back affordance reachable, and never show raw backend text. The compact
 * layout is used because the Mini App shell already provides the viewport padding.
 */
export default function MiniAppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} />
}
