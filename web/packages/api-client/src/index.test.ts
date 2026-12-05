import { describe, expect, it } from 'vitest'

import * as root from './index'
import * as mocks from './mocks'
import type {
  AdminLessonReviewInput,
  AdminListParams,
  AdminOrder,
  AdminOrderDetail,
  AdminPayment,
  AdminReasonInput,
  AdminSubscription,
  AdminSubscriptionActivateInput,
  AdminUser,
  AdminUserDetail,
  AdminUserUpdateInput,
  ApiClient,
  ApiClientOptions,
  ApiEnvelope,
  ApiErrorBody,
  ApiMeta,
  AskTutorInput,
  AuthSession,
  ChannelPost,
  ChannelPostCreateInput,
  Chapter,
  CreateOrderInput,
  Curriculum,
  EntitlementMap,
  FeedbackRow,
  Grade,
  Id,
  IngestionRun,
  IngestionRunDetail,
  IngestionRunItem,
  IngestionRunStatus,
  IntegerString,
  IsoDateTime,
  Lesson,
  LessonDetail,
  LessonSection,
  LessonSectionKind,
  LessonStatus,
  ListLessonsInput,
  LlmRequestLog,
  MeResponse,
  MessageFeedback,
  Order,
  OrderStatus,
  Paginated,
  PaymentStatus,
  Plan,
  PlanPrice,
  QueryValue,
  Refund,
  RefundInput,
  RequestOptions,
  SseEvent,
  Subject,
  Subscription,
  SubscriptionStatus,
  TelegramAccount,
  TutorAnswer,
  TutorSource,
  TutorStreamEvent,
  UsageSummary,
  User,
} from './index'

/**
 * Type-level guard for the public surface.
 *
 * The import list above is the assertion: if the package restructure drops one of
 * these names, `tsc` fails with TS2305 at the import. This alias exists so the
 * compiler cannot treat the type imports as unused.
 */
export type PreservedRootTypeExports = [
  ApiClient,
  ApiClientOptions,
  AskTutorInput,
  CreateOrderInput,
  ListLessonsInput,
  QueryValue,
  RequestOptions,
  AdminListParams,
  AdminLessonReviewInput,
  AdminOrder,
  AdminOrderDetail,
  AdminPayment,
  AdminReasonInput,
  AdminSubscription,
  AdminSubscriptionActivateInput,
  AdminUser,
  AdminUserDetail,
  AdminUserUpdateInput,
  ApiEnvelope<unknown>,
  ApiErrorBody,
  ApiMeta,
  AuthSession,
  ChannelPost,
  ChannelPostCreateInput,
  Chapter,
  Curriculum,
  EntitlementMap,
  FeedbackRow,
  Grade,
  Id,
  IngestionRun,
  IngestionRunDetail,
  IngestionRunItem,
  IngestionRunStatus,
  IntegerString,
  IsoDateTime,
  Lesson,
  LessonDetail,
  LessonSection,
  LessonSectionKind,
  LessonStatus,
  LlmRequestLog,
  MeResponse,
  MessageFeedback,
  Order,
  OrderStatus,
  Paginated<unknown>,
  PaymentStatus,
  Plan,
  PlanPrice,
  Refund,
  RefundInput,
  SseEvent,
  Subject,
  Subscription,
  SubscriptionStatus,
  TelegramAccount,
  TutorAnswer,
  TutorSource,
  TutorStreamEvent,
  UsageSummary,
  User,
]

/** Runtime values the root entry has always exported. */
const PRESERVED_RUNTIME_EXPORTS = [
  'createApiClient',
  'serializeQuery',
  'ApiError',
  'isApiError',
  'SseParser',
  'parseSseJson',
  'readSseStream',
] as const

/** Additions made by the restructure; callers can rely on these too. */
const ADDED_RUNTIME_EXPORTS = [
  'joinUrl',
  'toApiError',
  'isErrorBody',
  'readRequestId',
  'attachRequestId',
  'createIdempotencyKey',
  'withIdempotencyKey',
  'createOrderIdempotencyKey',
  'queryKeys',
] as const

describe('root entry — preserved public surface', () => {
  it('still exports every runtime value from the flat layout', () => {
    for (const name of PRESERVED_RUNTIME_EXPORTS) {
      expect(root, `${name} is missing from @scholarbot/api-client`).toHaveProperty(name)
    }
  })

  it('exports the restructure additions without breaking the old ones', () => {
    for (const name of ADDED_RUNTIME_EXPORTS) {
      expect(root, `${name} is missing from @scholarbot/api-client`).toHaveProperty(name)
    }
  })

  it('keeps the transport factory callable', () => {
    const api = root.createApiClient({ baseUrl: 'https://api.example.com/api/v1' })

    for (const method of ['request', 'get', 'getList', 'post', 'put', 'patch', 'delete'] as const) {
      expect(typeof api[method]).toBe('function')
    }

    for (const namespace of [
      'auth',
      'me',
      'catalog',
      'plans',
      'orders',
      'subscriptions',
      'tutor',
      'feedback',
      'admin',
    ] as const) {
      expect(api[namespace], `api.${namespace} is missing`).toBeTypeOf('object')
    }
  })
})

describe('mocks entry — compatibility shim', () => {
  it('re-exports the MSW handlers and fixtures from @scholarbot/testing', () => {
    expect(mocks.handlers.length).toBeGreaterThan(0)
    expect(mocks.resetMockState).toBeTypeOf('function')
    expect(mocks.grade.public_id).toBeTruthy()
    expect(mocks.khmerLongText.length).toBeGreaterThan(0)
  })

  it('exposes the envelope helpers', () => {
    expect(mocks.envelope({ ok: true })).toEqual({ data: { ok: true } })
    expect(mocks.paginated([], mocks.meta)).toEqual({ data: [], meta: mocks.meta })
  })
})
