/**
 * MSW 2.x handlers for the ScholarBot API.
 *
 * Handlers answer from the typed fixtures in `./fixtures`, so mocks are checked
 * against `../types` at compile time (FRONTEND_ARCHITECTURE.md §14). Import
 * `handlers` into a test's `setupServer(...)` or a Storybook/MSW worker.
 */

import { http, HttpResponse, type JsonBodyType, type ResponseResolver } from 'msw'

import type { ApiEnvelope, ApiMeta, Paginated } from '../types'
import * as fixtures from './fixtures'

/** Wrap a payload in the success envelope. */
export function envelope<T>(data: T, meta?: ApiMeta): ApiEnvelope<T> {
  return meta === undefined ? { data } : { data, meta }
}

/** Build a paginated envelope from a fixture list. */
export function paginated<T>(data: T[], meta: ApiMeta = fixtures.meta): Paginated<T> {
  return { data, meta }
}

/**
 * Build the standard error body.
 *
 * Mirrors the backend contract `{ error: { code, message, details } }`
 * (CONVENTIONS.md §5) so client error mapping is exercised faithfully.
 */
export function problemResponse(status: number, code: string, message: string, details?: unknown) {
  return HttpResponse.json(
    { error: { code, message, ...(details === undefined ? {} : { details }) } },
    { status },
  )
}

/** Placeholder for a `204 No Content` success. */
export function noContent(): Response {
  return new HttpResponse(null, { status: 204 })
}

/**
 * Optional per-handler override hook for failure-path tests.
 *
 * Tests can set `failWith = { status, code, message }` before rendering to make
 * the next request fail without rewriting the handler list.
 */
export interface MockFailure {
  status: number
  code: string
  message: string
}

/** Mutable failure switch shared by the handlers (test convenience). */
export const mockState: { failWith: MockFailure | null } = { failWith: null }

/** Response resolver that honours {@link mockState.failWith}. */
function guarded(respond: () => unknown): ResponseResolver {
  return () => {
    if (mockState.failWith) {
      const { status, code, message } = mockState.failWith
      return problemResponse(status, code, message)
    }
    // Fixtures are typed as interfaces, which MSW's `JsonBodyType` rejects
    // because interfaces get no implicit index signature. They are plain JSON
    // objects at runtime, so narrow once here instead of at every call site.
    return HttpResponse.json(respond() as JsonBodyType)
  }
}

export const handlers = [
  // ---- auth and me -------------------------------------------------------
  http.post('*/api/v1/auth/telegram-webapp', () =>
    HttpResponse.json(
      envelope({
        access_token: 'mock-access-token',
        token_type: 'Bearer',
        expires_in: 3600,
      }),
    ),
  ),
  http.get('*/api/v1/auth/me', guarded(() => envelope(fixtures.me))),
  http.post('*/api/v1/auth/logout', () => noContent()),

  http.get('*/api/v1/me', guarded(() => envelope(fixtures.me))),
  http.get('*/api/v1/me/subscription', guarded(() => envelope(fixtures.subscription))),
  http.get('*/api/v1/me/entitlements', guarded(() => envelope(fixtures.entitlements))),
  http.get('*/api/v1/me/usage', guarded(() => envelope(fixtures.usage))),

  // ---- catalog -----------------------------------------------------------
  http.get('*/api/v1/catalog/grades', guarded(() => envelope(fixtures.grades))),
  http.get('*/api/v1/catalog/subjects', guarded(() => envelope(fixtures.subjects))),
  http.get('*/api/v1/catalog/chapters', guarded(() => envelope(fixtures.chapters))),
  http.get('*/api/v1/catalog/lessons', guarded(() => paginated(fixtures.lessons))),
  http.get('*/api/v1/catalog/lessons/:id', ({ params }) => {
    if (mockState.failWith) {
      const { status, code, message } = mockState.failWith
      return problemResponse(status, code, message)
    }
    if (params.id !== fixtures.lessonDetail.public_id) {
      return problemResponse(404, 'not_found', 'Lesson not found')
    }
    return HttpResponse.json(envelope(fixtures.lessonDetail))
  }),

  // ---- plans, orders, subscriptions -------------------------------------
  http.get('*/api/v1/plans', guarded(() => envelope(fixtures.plans))),
  http.post('*/api/v1/orders', guarded(() => envelope(fixtures.order))),
  http.get('*/api/v1/orders/:id', ({ params }) => {
    if (params.id !== fixtures.order.public_id) {
      return problemResponse(404, 'not_found', 'Order not found')
    }
    return HttpResponse.json(envelope(fixtures.order))
  }),
  http.post('*/api/v1/subscriptions/cancel', guarded(() => envelope(fixtures.subscription))),

  // ---- AI tutor ----------------------------------------------------------
  http.post('*/api/v1/tutor/ask', guarded(() => envelope(fixtures.tutorAnswer))),
  http.post('*/api/v1/tutor/stream', () => {
    const frames = [
      { event: 'start', data: JSON.stringify({ type: 'start', message_id: 'msg_stream_01' }) },
      { event: 'delta', data: JSON.stringify({ type: 'delta', text: 'សមីការ' }) },
      { event: 'delta', data: JSON.stringify({ type: 'delta', text: 'ដឺក្រេទីពីរ' }) },
      {
        event: 'sources',
        data: JSON.stringify({ type: 'sources', sources: fixtures.tutorAnswer.sources }),
      },
      { event: 'done', data: JSON.stringify({ type: 'done', answer: fixtures.tutorAnswer }) },
    ]

    const body = frames.map((frame) => `event: ${frame.event}\ndata: ${frame.data}\n\n`).join('')

    return new HttpResponse(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }),

  // ---- feedback ----------------------------------------------------------
  http.post('*/api/v1/feedback', () =>
    HttpResponse.json(
      envelope({
        message_id: fixtures.tutorAnswer.message_id,
        rating: 1 as const,
        comment: null,
        created_at: '2025-01-15T10:06:00Z',
      }),
    ),
  ),

  // ---- admin: users ------------------------------------------------------
  http.get('*/api/v1/admin/users', guarded(() => paginated(fixtures.adminUsers))),
  http.get('*/api/v1/admin/users/:id', ({ params }) => {
    if (params.id !== fixtures.adminUserDetail.public_id) {
      return problemResponse(404, 'not_found', 'User not found')
    }
    return HttpResponse.json(envelope(fixtures.adminUserDetail))
  }),
  http.patch('*/api/v1/admin/users/:id', () =>
    HttpResponse.json(envelope({ ...fixtures.adminUser, role: 'staff' as const })),
  ),

  // ---- admin: subscriptions ---------------------------------------------
  http.get('*/api/v1/admin/subscriptions', guarded(() => paginated([fixtures.adminSubscription]))),
  http.get('*/api/v1/admin/subscriptions/:id', guarded(() => envelope(fixtures.adminSubscription))),
  http.post('*/api/v1/admin/subscriptions/:id/activate', () =>
    HttpResponse.json(envelope(fixtures.adminSubscription)),
  ),
  http.post('*/api/v1/admin/subscriptions/:id/cancel', () =>
    HttpResponse.json(envelope({ ...fixtures.adminSubscription, cancel_at_period_end: true })),
  ),

  // ---- admin: orders and payments ---------------------------------------
  http.get('*/api/v1/admin/orders', guarded(() => paginated([fixtures.adminOrder]))),
  http.get('*/api/v1/admin/orders/:id', ({ params }) => {
    if (params.id !== fixtures.adminOrderDetail.public_id) {
      return problemResponse(404, 'not_found', 'Order not found')
    }
    return HttpResponse.json(envelope(fixtures.adminOrderDetail))
  }),
  http.post('*/api/v1/admin/orders/:id/refund', () => HttpResponse.json(envelope(fixtures.refund))),
  http.get('*/api/v1/admin/payments', guarded(() => paginated([fixtures.adminPayment]))),

  // ---- admin: ingestion --------------------------------------------------
  http.get('*/api/v1/admin/ingestion-runs', guarded(() => paginated([fixtures.ingestionRun]))),
  http.get('*/api/v1/admin/ingestion-runs/:id', guarded(() => envelope(fixtures.ingestionRunDetail))),

  // ---- admin: lessons ----------------------------------------------------
  http.get('*/api/v1/admin/lessons', guarded(() => paginated(fixtures.lessons))),
  http.get('*/api/v1/admin/lessons/:id', ({ params }) => {
    if (params.id !== fixtures.lessonDetail.public_id) {
      return problemResponse(404, 'not_found', 'Lesson not found')
    }
    return HttpResponse.json(envelope(fixtures.lessonDetail))
  }),
  http.post('*/api/v1/admin/lessons/:id/review', () =>
    HttpResponse.json(envelope({ ...fixtures.lesson, status: 'review' as const })),
  ),
  http.post('*/api/v1/admin/lessons/:id/publish', () =>
    HttpResponse.json(
      envelope({ ...fixtures.lesson, status: 'published' as const, published_at: '2025-01-15T12:00:00Z' }),
    ),
  ),

  // ---- admin: channel posts ---------------------------------------------
  http.get('*/api/v1/admin/channel-posts', guarded(() => paginated([fixtures.channelPost]))),
  http.post('*/api/v1/admin/channel-posts', () => HttpResponse.json(envelope(fixtures.channelPost))),
  http.post('*/api/v1/admin/channel-posts/:id/dispatch', () =>
    HttpResponse.json(envelope({ ...fixtures.channelPost, status: 'dispatched' as const })),
  ),

  // ---- admin: llm requests and feedback ---------------------------------
  http.get('*/api/v1/admin/llm-requests', guarded(() => paginated([fixtures.llmRequestLog]))),
  http.get('*/api/v1/admin/feedback', guarded(() => paginated([fixtures.feedbackRow]))),
]

/** Reset mutable mock state between tests. */
export function resetMockState(): void {
  mockState.failWith = null
}
