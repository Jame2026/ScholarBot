import { describe, expect, it } from 'vitest'

import * as react from './index'
import { queryKeys } from '../query-keys'

/**
 * The `react` entry is client-only (`'use client'`), so this suite checks wiring
 * rather than rendering: every hook the app layer imports must exist, and the
 * barrel must re-export the shared query keys so a hook and its invalidation
 * cannot diverge (FRONTEND_ARCHITECTURE.md §15).
 *
 * Hook behaviour is exercised through the transport tests in `../core`, because
 * TanStack Query's own state machine is not this package's code to test.
 */
const REQUIRED_HOOK_EXPORTS = [
  'ApiClientProvider',
  'useApiClient',
  'useChapters',
  'useCreateOrder',
  'useEntitlements',
  'useGrades',
  'useLesson',
  'useLessons',
  'useMe',
  'useOrderStatus',
  'usePlans',
  'useSubjects',
  'useSubscription',
  'useTutorChat',
  'useTutorFeedback',
  'useTutorUsage',
  'useUsage',
] as const

describe('react entry', () => {
  it('exports every hook the client components depend on', () => {
    for (const name of REQUIRED_HOOK_EXPORTS) {
      expect(react, `${name} is missing from @scholarbot/api-client/react`).toHaveProperty(name)
      expect(typeof (react as Record<string, unknown>)[name]).toBe('function')
    }
  })

  it('re-exports the shared query keys instead of defining its own', () => {
    expect(react.queryKeys).toBe(queryKeys)
  })

  it('exposes the checkout polling interval so screens can label the wait', () => {
    expect(react.ORDER_POLL_INTERVAL_MS).toBeGreaterThan(0)
  })

  it('keeps polling until the backend settles the order', () => {
    expect(react.isOrderSettled('created')).toBe(false)
    expect(react.isOrderSettled('awaiting_payment')).toBe(false)
    expect(react.isOrderSettled('paid')).toBe(true)
    expect(react.isOrderSettled('expired')).toBe(true)
    expect(react.isOrderSettled('failed')).toBe(true)
    expect(react.isOrderSettled('refunded')).toBe(true)
  })
})
