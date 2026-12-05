'use client'

import { useCallback, useSyncExternalStore } from 'react'

import {
  getLargeTextServerSnapshot,
  getLargeTextSnapshot,
  setLargeTextPreference,
  subscribeLargeText,
} from '@/shared/lib/local-preference'

/**
 * Large-text reading mode.
 *
 * Persisted in localStorage because it is a display preference, not user data.
 * The value lives in a small external store so render stays pure and hydration
 * starts from the default (`false`) — no effect, no flash of the wrong size.
 */
export function useLargeText(): {
  readonly largeText: boolean
  readonly toggleLargeText: () => void
} {
  const largeText = useSyncExternalStore(
    subscribeLargeText,
    getLargeTextSnapshot,
    getLargeTextServerSnapshot,
  )

  const toggleLargeText = useCallback(() => {
    setLargeTextPreference(!getLargeTextSnapshot())
  }, [])

  return { largeText, toggleLargeText }
}
