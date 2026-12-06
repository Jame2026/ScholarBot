/**
 * `@scholarbot/api-client` — typed transport, wire types, and query keys.
 *
 * Entry points (FRONTEND_ARCHITECTURE.md §3):
 *
 * - `@scholarbot/api-client` — transport, wire types, query keys (any runtime).
 * - `@scholarbot/api-client/react` — TanStack Query hooks (client components).
 * - `@scholarbot/api-client/server` — request-bound client (server only).
 *
 * MSW handlers and fixtures live in `@scholarbot/testing`, which depends on this
 * package for its wire types; this package must never depend back on it.
 */

// --- transport ---------------------------------------------------------------
export {
  createApiClient,
  joinUrl,
  serializeQuery,
  type ApiClient,
  type ApiClientOptions,
  type ApiTransport,
  type QueryValue,
  type RequestOptions,
} from './core/fetcher'
export { ApiError, isApiError, isErrorBody, toApiError } from './core/errors'
export {
  attachRequestId,
  readRequestId,
  REQUEST_ID_HEADER,
  REQUEST_ID_REQUEST_HEADER,
} from './core/request-id'
export { createIdempotencyKey, IDEMPOTENCY_HEADER, withIdempotencyKey } from './core/idempotency'

// --- SSE ---------------------------------------------------------------------
export { SseParser, parseSseJson, readSseStream, type SseEvent } from './core/sse'

// --- query keys --------------------------------------------------------------
export { queryKeys, type QueryKey } from './query-keys'

// --- shared wire primitives --------------------------------------------------
export type {
  ApiEnvelope,
  ApiErrorBody,
  ApiMeta,
  Id,
  IntegerString,
  IsoDateTime,
  Paginated,
} from './core/wire'

// --- generated OpenAPI types (do not edit; see `pnpm generate`) --------------
export type {
  paths as ApiPaths,
  components as ApiComponents,
  operations as ApiOperations,
} from './generated/schema'

// --- endpoints: auth and the current user ------------------------------------
export type { AuthEndpoints, AuthSession, User } from './endpoints/auth'

// --- endpoints: lessons / catalog --------------------------------------------
export type {
  Chapter,
  Grade,
  Lesson,
  LessonDetail,
  LessonSection,
  LessonSectionKind,
  LessonStatus,
  LessonsEndpoints,
  ListLessonsInput,
  Subject,
} from './endpoints/lessons'

// --- endpoints: billing ------------------------------------------------------
export type {
  BillingEndpoints,
  BillingInterval,
  ContinueLesson,
  EntitlementMap,
  LessonProgress,
  MeEndpoints,
  MeResponse,
  Plan,
  PlanPrice,
  PlansEndpoints,
  Subscription,
  SubscriptionsEndpoints,
  SubjectProgress,
  SubscriptionStatus,
  UpdateProfileInput,
  ProgressSummary,
  UsageSummary,
} from './endpoints/billing'

// --- endpoints: orders -------------------------------------------------------
export type {
  Checkout,
  CreateOrderInput,
  Order,
  OrderStatus,
  OrdersEndpoints,
  PaymentStatus,
} from './endpoints/orders'
export { createOrderIdempotencyKey } from './endpoints/orders'

// --- endpoints: tutor --------------------------------------------------------
export type {
  AskTutorInput,
  FeedbackEndpoints,
  FeedbackRating,
  MessageFeedback,
  StreamRequestInit,
  StreamTransport,
  TutorAnswer,
  TutorEndpoints,
  TutorSource,
  TutorStreamEvent,
} from './endpoints/tutor'

// --- endpoints: admin --------------------------------------------------------
export type {
  AdminAuditLogListParams,
  AdminChannelPostsEndpoints,
  AdminEndpoints,
  AdminFeedbackEndpoints,
  AdminIngestionEndpoints,
  AdminLesson,
  AdminLessonDetail,
  AdminLessonReviewInput,
  AdminLessonSection,
  AdminLessonSectionType,
  AdminLessonStatus,
  AdminLessonsEndpoints,
  AdminListParams,
  AdminLlmRequestsEndpoints,
  AdminOrder,
  AdminOrderDetail,
  AdminOrderStatus,
  AdminOrdersEndpoints,
  AdminOverview,
  AdminOverviewEndpoints,
  AdminPayment,
  AdminReasonInput,
  AdminRoleChangeInput,
  AdminSubscription,
  AdminSubscriptionActionInput,
  AdminSubscriptionStatus,
  AdminSubscriptionsEndpoints,
  AdminUser,
  AdminUsersEndpoints,
  AuditLog,
  ChannelPost,
  FeedbackRow,
  IngestionRun,
  IngestionRunDetail,
  IngestionRunItem,
  IngestionRunStatus,
  LlmRequestLog,
  Refund,
  RefundInput,
} from './endpoints/admin'
