import { NO_STORE, getServerApiClient, plansCache } from '@/lib/api-server'
import type { EntitlementMap, Plan, Subscription } from '@scholarbot/api-client'

import { planKeys } from './keys'

/**
 * Server-side billing reads.
 *
 * Plans and prices are public, cacheable reference data (tag `plans`); the
 * student's own subscription and entitlements are `no-store`. The UI displays
 * these values and never re-implements plan logic (FRONTEND_ARCHITECTURE.md §4).
 */

/** All active plans with their prices and entitlements. */
export async function getPlans(): Promise<Plan[]> {
  const api = getServerApiClient(plansCache())
  return api.plans.list()
}

/** The student's subscription, or `null` on the free tier. */
export async function getSubscription(): Promise<Subscription | null> {
  const api = getServerApiClient(NO_STORE)

  try {
    return await api.me.subscription()
  } catch {
    return null
  }
}

/** Entitlement map used for access and quota display. */
export async function getEntitlements(): Promise<EntitlementMap> {
  const api = getServerApiClient(NO_STORE)

  try {
    return await api.me.entitlements()
  } catch {
    return {}
  }
}

/** Re-exported so pages can build query keys without importing two modules. */
export { planKeys }
