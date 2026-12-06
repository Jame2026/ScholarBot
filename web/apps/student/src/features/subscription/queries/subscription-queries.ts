import 'server-only'

import { unstable_cache } from 'next/cache'

import type { EntitlementMap, Plan, Subscription } from '@scholarbot/api-client'

import { PLANS_REVALIDATE_SECONDS, getPublicApiClient, getUserApiClient } from '@/server/api'

import { planKeys } from './keys'

/**
 * Server-side billing reads.
 *
 * Plans and prices are public reference data, so they are cached under the `plans`
 * tag and served from an anonymous client. The student's own subscription and
 * entitlements are `no-store` and always go through the session-bound client — the
 * UI displays these values and never re-implements plan logic
 * (FRONTEND_ARCHITECTURE.md §4).
 */

const publicApi = getPublicApiClient()

/** All active plans with their prices and entitlements. */
export const getPlans = unstable_cache(
  async (): Promise<Plan[]> => publicApi.plans.list(),
  ['student:plans:list'],
  { tags: [planKeys.all[0]], revalidate: PLANS_REVALIDATE_SECONDS },
)

/** The student's subscription, or `null` on the free tier. */
export async function getSubscription(): Promise<Subscription | null> {
  try {
    return await getUserApiClient().me.subscription()
  } catch {
    // Anonymous or expired session: render the free-tier state.
    return null
  }
}

/** Entitlement map used for access and quota display. */
export async function getEntitlements(): Promise<EntitlementMap | null> {
  try {
    return await getUserApiClient().me.entitlements()
  } catch {
    return null
  }
}
