/**
 * Plans query hook.
 *
 * Pricing is backend-owned: the plan picker renders `amount_minor` + `currency`
 * through the shared money helper and reads entitlements verbatim
 * (FRONTEND_ARCHITECTURE.md §9.3).
 */

'use client'

import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '../query-keys'
import { useApiClient } from './api-client-provider'

/** Plans change on an editorial cadence. */
const PLANS_STALE_MS = 10 * 60 * 1000

/** Active plans with their prices and entitlements. */
export function usePlans() {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.plans.list(),
    queryFn: () => api.plans.list(),
    staleTime: PLANS_STALE_MS,
  })
}
