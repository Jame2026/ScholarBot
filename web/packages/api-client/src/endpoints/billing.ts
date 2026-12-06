/**
 * Plans, the caller's profile, subscription, entitlements and lesson progress.
 */
import type { ApiTransport } from '../core/fetcher'
import type { Id, IsoDateTime } from '../core/wire'
import type { User } from './auth'
import type { Subject } from './lessons'

export type BillingInterval = 'month' | 'quarter' | 'year'

/** One price of a plan, in minor units (cents for USD, riel for KHR). */
export interface PlanPrice {
  id: Id
  currency: 'USD' | 'KHR'
  amount_minor: number
  interval: BillingInterval
  interval_count: number
}

/**
 * Entitlements resolved by the backend. The UI reads these and never
 * re-implements plan logic.
 */
export interface EntitlementMap {
  limits: Record<string, number>
  flags: Record<string, boolean>
  scopes?: Record<string, unknown>
  status: string
  plan_id?: Id
}

export interface Plan {
  id: Id
  code: string
  name_km: string
  name_en: string
  tier: string
  prices: PlanPrice[]
  entitlements: EntitlementMap
}

export type SubscriptionStatus = 'pending' | 'active' | 'past_due' | 'canceled' | 'expired'

export interface Subscription {
  public_id: Id
  plan_id: Id
  plan_price_id: Id
  status: SubscriptionStatus
  current_period_start: IsoDateTime | null
  current_period_end: IsoDateTime | null
  cancel_at_period_end: boolean
  grace_until: IsoDateTime | null
}

/** Today's tutor quota (`GET /tutor/usage`). */
export interface UsageSummary {
  key: string
  limit: number
  used: number
  remaining: number
}

/** `GET /me` returns the caller's profile. */
export type MeResponse = User

export interface UpdateProfileInput {
  display_name?: string
  grade_id?: number | null
  locale?: 'km' | 'en'
}

export interface SubjectProgress {
  subject: Subject
  completed: number
  total: number
  percent: number
}

/** The lesson to resume, with the ids its reader route needs. */
export interface ContinueLesson {
  lesson_id: Id
  chapter_id: Id
  subject_id: Id
  title_km: string
  number: number
  opened_at: IsoDateTime
}

/** Own progress across the caller's grade (every lesson when no grade is set). */
export interface ProgressSummary {
  completed: number
  total: number
  percent: number
  subjects: SubjectProgress[]
  continue: ContinueLesson | null
  completed_lesson_ids: string[]
}

export interface LessonProgress {
  lesson_id: Id
  last_opened_at: IsoDateTime
  completed_at: IsoDateTime | null
}

export interface PlansEndpoints {
  list: () => Promise<Plan[]>
}

export interface MeEndpoints {
  get: () => Promise<MeResponse>
  update: (input: UpdateProfileInput) => Promise<MeResponse>
  subscription: () => Promise<Subscription | null>
  entitlements: () => Promise<EntitlementMap>
  progress: () => Promise<ProgressSummary>
  openLesson: (lessonId: Id) => Promise<void>
  completeLesson: (lessonId: Id) => Promise<LessonProgress>
}

export interface SubscriptionsEndpoints {
  /** Cancels at the end of the current period. */
  cancel: () => Promise<Subscription>
}

export interface BillingEndpoints {
  plans: PlansEndpoints
  me: MeEndpoints
  subscriptions: SubscriptionsEndpoints
}

export function createBillingEndpoints(http: ApiTransport): BillingEndpoints {
  const lesson = (id: Id) => `/me/lessons/${encodeURIComponent(id)}`
  return {
    plans: {
      list: () => http.get<Plan[]>('/plans'),
    },
    me: {
      get: () => http.get<MeResponse>('/me'),
      update: (input) => http.patch<MeResponse>('/me', input),
      subscription: () => http.get<Subscription | null>('/me/subscription'),
      entitlements: () => http.get<EntitlementMap>('/me/entitlements'),
      progress: () => http.get<ProgressSummary>('/me/progress'),
      openLesson: async (lessonId) => {
        await http.request<void>('POST', `${lesson(lessonId)}/open`)
      },
      completeLesson: (lessonId) => http.post<LessonProgress>(`${lesson(lessonId)}/complete`),
    },
    subscriptions: {
      cancel: () => http.post<Subscription>('/me/subscription/cancel'),
    },
  }
}
