/**
 * Wire types for the ScholarBot API.
 *
 * These mirror the backend JSON exactly: **snake_case** field names, ISO-8601
 * UTC timestamps, and `BigInt` columns sent as `string | number`
 * (CONVENTIONS.md §5). Nothing here is generated from OpenAPI yet — the
 * generated schema would replace this file once `docs/openapi` is published.
 */

/** Externally visible IDs are `public_id` strings (never database integers). */
export type Id = string

/** ISO-8601 timestamp, e.g. `2025-01-15T10:30:00Z`. */
export type IsoDateTime = string

/**
 * A BIGINT column serialized as JSON.
 *
 * Go's `encoding/json` emits large integers as numbers, but anything beyond
 * `Number.MAX_SAFE_INTEGER` loses precision, so the backend may send a string.
 * Money helpers accept both.
 */
export type IntegerString = string | number

/** Success envelope: `{ data, meta }`. Lists carry pagination in `meta`. */
export interface ApiEnvelope<T> {
  data: T
  meta?: ApiMeta
}

/** Pagination metadata returned with list responses. */
export interface ApiMeta {
  page: number
  per_page: number
  total: number
  total_pages: number
}

/** An unwrapped list response. */
export interface Paginated<T> {
  data: T[]
  meta: ApiMeta
}

/** Error body: `{ error: { code, message, details } }`. */
export interface ApiErrorBody {
  error: {
    code: string
    message: string
    details?: unknown
  }
}

// ---------------------------------------------------------------------------
// Auth and the current user
// ---------------------------------------------------------------------------

/** Response from `POST /auth/telegram-webapp`. */
export interface AuthSession {
  access_token: string
  token_type: string
  expires_in: number
}

/** A student or staff account. */
export interface User {
  public_id: Id
  telegram_id: number | null
  telegram_username: string | null
  first_name: string
  last_name: string | null
  language: 'km' | 'en'
  role: 'student' | 'staff' | 'admin'
  grade_id: Id | null
  created_at: IsoDateTime
}

/** `GET /me` — identity, entitlements, subscription, and quota in one call. */
export interface MeResponse {
  user: User
  entitlements: EntitlementMap
  subscription: Subscription | null
  usage: UsageSummary
}

/**
 * Entitlement flags resolved by the backend.
 *
 * Business rules live in the backend (FRONTEND_ARCHITECTURE.md §4); the UI only
 * reads these values. Boolean features are `true`/`false`, quotas are numbers.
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

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

/** A school grade (e.g. grade 12). */
export interface Grade {
  public_id: Id
  code: string
  name_km: string
  name_en: string
  sort_order: number
}

/** A subject within a grade. */
export interface Subject {
  public_id: Id
  grade_id: Id
  code: string
  name_km: string
  name_en: string
  icon: string | null
  sort_order: number
}

/** A curriculum a grade follows. */
export interface Curriculum {
  public_id: Id
  code: string
  name_km: string
  name_en: string
}

/** A chapter inside a subject. */
export interface Chapter {
  public_id: Id
  subject_id: Id
  title_km: string
  title_en: string
  sort_order: number
  lesson_count: number
}

/** Lesson lifecycle: draft -> review -> published. */
export type LessonStatus = 'draft' | 'review' | 'published'

/** A lesson in a list. */
export interface Lesson {
  public_id: Id
  chapter_id: Id
  subject_id: Id
  grade_id: Id
  title_km: string
  title_en: string
  status: LessonStatus
  estimated_minutes: number
  sort_order: number
  published_at: IsoDateTime | null
}

/** Structured lesson content kinds (never raw HTML). */
export type LessonSectionKind = 'text' | 'example' | 'exercise' | 'summary'

/** One structured section of a lesson. */
export interface LessonSection {
  public_id: Id
  kind: LessonSectionKind
  title_km: string | null
  title_en: string | null
  body_md: string
  sort_order: number
}

/** `GET /catalog/lessons/{id}` — a lesson with its sections and progress. */
export interface LessonDetail extends Lesson {
  sections: LessonSection[]
  progress: { completed: boolean; scroll_position: number } | null
}

// ---------------------------------------------------------------------------
// Plans, subscriptions, orders, payments
// ---------------------------------------------------------------------------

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

/** Order lifecycle status. */
export type OrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded'

/** Payment lifecycle status. */
export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded'

/** A checkout order. Poll `status` — success is only what the backend reports. */
export interface Order {
  public_id: Id
  plan_id: Id
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  status: OrderStatus
  payment_url: string | null
  qr_string: string | null
  expires_at: IsoDateTime
  created_at: IsoDateTime
  paid_at: IsoDateTime | null
}

// ---------------------------------------------------------------------------
// AI tutor
// ---------------------------------------------------------------------------

/** A lesson the tutor's answer cites. */
export interface TutorSource {
  lesson_id: Id
  lesson_title_km: string
  lesson_title_en: string
  section_id: Id | null
  score: number
}

/** A completed tutor answer. */
export interface TutorAnswer {
  message_id: Id
  answer_md: string
  sources: TutorSource[]
  answered_at: IsoDateTime
}

/**
 * One event from the tutor SSE stream.
 *
 * Discriminated by `type`; `delta` carries incremental text and `done` the
 * final answer so a client can stream and then reconcile.
 */
export type TutorStreamEvent =
  | { type: 'start'; message_id: Id }
  | { type: 'delta'; text: string }
  | { type: 'sources'; sources: TutorSource[] }
  | { type: 'done'; answer: TutorAnswer }
  | { type: 'error'; code: string; message: string }

/** Stored feedback on a tutor message. */
export interface MessageFeedback {
  message_id: Id
  rating: 1 | -1
  comment: string | null
  created_at: IsoDateTime
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

/**
 * Shared admin list query.
 *
 * Admin tables are server-paginated (FRONTEND_ARCHITECTURE.md §9.4), so filters
 * and sorting travel to the API rather than being applied client-side.
 */
export interface AdminListParams {
  page?: number
  per_page?: number
  q?: string
  status?: string
  /** Filter by role for user lists (`student`/`staff`/`admin`). */
  role?: string
  sort?: string
  direction?: 'asc' | 'desc'
}

/** An admin-visible user account. */
export interface AdminUser {
  public_id: Id
  telegram_id: number | null
  telegram_username: string | null
  first_name: string
  last_name: string | null
  language: 'km' | 'en'
  role: 'student' | 'staff' | 'admin'
  status: 'active' | 'blocked' | 'deleted'
  grade_id: Id | null
  created_at: IsoDateTime
  updated_at: IsoDateTime
  last_seen_at: IsoDateTime | null
}

/** A Telegram account linked to an admin user. */
export interface TelegramAccount {
  telegram_id: number
  username: string | null
  first_name: string
  last_name: string | null
  is_primary: boolean
}

/** `GET /admin/v1/users/{id}` — the user plus relations for the detail page. */
export interface AdminUserDetail extends AdminUser {
  telegram_accounts: TelegramAccount[]
  subscription: AdminSubscription | null
  orders: AdminOrder[]
}

/** Fields an admin may change on a user. */
export interface AdminUserUpdateInput {
  role?: AdminUser['role']
  status?: AdminUser['status']
  note?: string
}

/** An admin-visible subscription row. */
export interface AdminSubscription {
  public_id: Id
  user_id: Id
  user_name: string
  plan_id: Id
  plan_code: string
  status: SubscriptionStatus
  started_at: IsoDateTime
  current_period_end: IsoDateTime
  cancel_at_period_end: boolean
  created_at: IsoDateTime
}

/** Manual activation input (requires a reason for the audit log). */
export interface AdminSubscriptionActivateInput {
  plan_id: Id
  reason: string
}

/** An admin-visible order row. */
export interface AdminOrder {
  public_id: Id
  user_id: Id
  user_name: string
  plan_id: Id
  plan_code: string
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  status: OrderStatus
  created_at: IsoDateTime
  paid_at: IsoDateTime | null
}

/**
 * `GET /admin/v1/orders/{id}` — the order plus its payments and refunds.
 *
 * The detail page needs the full money trail (status timeline, provider
 * references, refunds), and refunds are not exposed by any list endpoint.
 */
export interface AdminOrderDetail extends AdminOrder {
  payments: AdminPayment[]
  refunds: Refund[]
}

/** Refund input; an omitted amount refunds the full order. */
export interface RefundInput {
  amount_minor?: IntegerString
  reason: string
}

/** A recorded refund. */
export interface Refund {
  public_id: Id
  order_id: Id
  amount_minor: IntegerString
  currency: 'USD' | 'KHR'
  reason: string
  status: 'pending' | 'succeeded' | 'failed'
  created_at: IsoDateTime
}

/** An admin-visible payment row. */
export interface AdminPayment {
  public_id: Id
  order_id: Id
  provider: string
  provider_ref: string
  currency: 'USD' | 'KHR'
  amount_minor: IntegerString
  status: PaymentStatus
  created_at: IsoDateTime
}

/** Ingestion run lifecycle. */
export type IngestionRunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'partial'

/** Document ingestion run. */
export interface IngestionRun {
  public_id: Id
  source: string
  status: IngestionRunStatus
  items_total: number
  items_succeeded: number
  items_failed: number
  started_at: IsoDateTime
  finished_at: IsoDateTime | null
}

/** One document processed inside an ingestion run. */
export interface IngestionRunItem {
  public_id: Id
  run_id: Id
  external_ref: string
  content_hash: string
  status: 'pending' | 'succeeded' | 'failed' | 'skipped'
  error: string | null
}

/** `GET /admin/v1/ingestion-runs/{id}` — a run with its items. */
export interface IngestionRunDetail extends IngestionRun {
  items: IngestionRunItem[]
}

/** A Telegram channel post. */
export interface ChannelPost {
  public_id: Id
  body: string
  status: 'draft' | 'scheduled' | 'dispatched' | 'failed'
  scheduled_at: IsoDateTime | null
  dispatched_at: IsoDateTime | null
  created_at: IsoDateTime
}

/** Create-post input. */
export interface ChannelPostCreateInput {
  body: string
  scheduled_at?: IsoDateTime
}

/** One LLM request record. */
export interface LlmRequestLog {
  public_id: Id
  model: string
  prompt_version: string
  tokens_in: number
  tokens_out: number
  cost_minor: IntegerString
  currency: 'USD'
  latency_ms: number
  status: 'succeeded' | 'failed'
  created_at: IsoDateTime
}

/** A student's feedback on a tutor answer. */
export interface FeedbackRow {
  public_id: Id
  message_id: Id
  user_id: Id
  user_name: string
  rating: 1 | -1
  comment: string | null
  created_at: IsoDateTime
}

/** Lesson review input (approve or reject a draft). */
export interface AdminLessonReviewInput {
  action: 'approve' | 'reject'
  notes?: string
}

/** Optional reason attached to sensitive admin actions. */
export interface AdminReasonInput {
  reason?: string
}
