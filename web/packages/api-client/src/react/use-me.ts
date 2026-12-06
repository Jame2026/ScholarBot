/**
 * Current-user query hooks: identity, entitlements, subscription, quota.
 *
 * User-specific data is never cached across sessions, so `staleTime` stays at the
 * TanStack default and the client is expected to be the per-request one.
 */

'use client'

import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '../query-keys'
import { useApiClient } from './api-client-provider'

/** Identity + entitlements + subscription + quota in one request. */
export function useMe() {
  const api = useApiClient()

  return useQuery({ queryKey: queryKeys.me.detail(), queryFn: () => api.me.get() })
}

/** Resolved entitlement flags (feature gates read these, never plan logic). */
export function useEntitlements() {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.me.entitlements(),
    queryFn: () => api.me.entitlements(),
  })
}

/** Daily tutor/lesson quota snapshot. */
export function useUsage() {
  const api = useApiClient()

  return useQuery({ queryKey: queryKeys.me.usage(), queryFn: () => api.tutor.usage() })
}

/** Own lesson progress, per subject, with the lesson to continue. */
export function useProgress() {
  const api = useApiClient()

  return useQuery({ queryKey: queryKeys.me.progress(), queryFn: () => api.me.progress() })
}

/** The current subscription, or `null` on the free tier. */
export function useSubscription() {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.subscriptions.current(),
    queryFn: () => api.me.subscription(),
  })
}
