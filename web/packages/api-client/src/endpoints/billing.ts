/**
 * Billing: plans, the current user, subscription state, and entitlements.
 *
 * Business rules live in the backend (FRONTEND_ARCHITECTURE.md §4): the UI only
 * reads `entitlements` and `usage` and never re-implements plan logic.
 */

import type { ApiTransport } from '../core/fetcher'
import type { Id, IntegerString, IsoDateTime } from '../core/wire'
import type { User } from './auth'

/** A plan price in one currency. Amount is in minor units. */
export interface PlanPrice {
  public_id: Id
  plan_id: Id
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  is_active: boolean
}

/** A purchasable plan with its prices and entitlements. */
export interface Plan {
  public_id: Id
  code: string
  name_km: string
  name_en: string
  description_km: string | null
  description_en: string | null
  days: number
  is_active: boolean
  prices: PlanPrice[]
  entitlements: EntitlementMap
}

/** Subscription lifecycle status. */
export type SubscriptionStatus = 'active' | 'grace' | 'expired' | 'cancelled'

/** A user's subscription to a plan. */
export interface Subscription {
  public_id: Id
  user_id: Id
  plan_id: Id
  plan_code: string
  status: SubscriptionStatus
  started_at: IsoDateTime
  current_period_end: IsoDateTime
  cancel_at_period_end: boolean
}

/**
 * Entitlement flags resolved by the backend.
 *
 * Boolean features are `true`/`false`, quotas are numbers. The UI reads these
 * values; it never derives them from a plan (FRONTEND_ARCHITECTURE.md §4).
 */
export interface EntitlementMap {
  [feature: string]: boolean | number
}

/** Daily quota snapshot. */
export interface UsageSummary {
  period_start: IsoDateTime
  period_end: IsoDateTime
  tutor_questions_used: number
  tutor_questions_limit: number
  lessons_read: number
  lessons_read_limit: number
}

/** `GET /me` — identity, entitlements, subscription, and quota in one call. */
export interface MeResponse {
  user: User
  entitlements: EntitlementMap
  subscription: Subscription | null
  usage: UsageSummary
}

/** Plans namespace. */
export interface PlansEndpoints {
  /** Active plans with their prices and entitlements. */
  list: () => Promise<Plan[]>
}

/** Current-user namespace. */
export interface MeEndpoints {
  /** Identity + entitlements + subscription + quota in one round trip. */
  get: () => Promise<MeResponse>
  /** The current subscription, or `null` on the free tier. */
  subscription: () => Promise<Subscription | null>
  /** Resolved entitlement flags. */
  entitlements: () => Promise<EntitlementMap>
  /** Daily quota snapshot. */
  usage: () => Promise<UsageSummary>
}

/** Subscription lifecycle namespace. */
export interface SubscriptionsEndpoints {
  /** Cancel renewal at the end of the current period. */
  cancel: () => Promise<Subscription>
}

/** The three billing namespaces, grouped because they share plan/entitlement types. */
export interface BillingEndpoints {
  plans: PlansEndpoints
  me: MeEndpoints
  subscriptions: SubscriptionsEndpoints
}

/** Build the billing endpoints on top of the shared transport. */
export function createBillingEndpoints(http: ApiTransport): BillingEndpoints {
  return {
    plans: {
      list: () => http.get<Plan[]>('/plans'),
    },
    me: {
      get: () => http.get<MeResponse>('/me'),
      subscription: () => http.get<Subscription | null>('/me/subscription'),
      entitlements: () => http.get<EntitlementMap>('/me/entitlements'),
      usage: () => http.get<UsageSummary>('/me/usage'),
    },
    subscriptions: {
      cancel: () => http.post<Subscription>('/subscriptions/cancel'),
    },
  }
}
