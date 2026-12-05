/**
 * MSW 2.x handlers for the ScholarBot API.
 *
 * Handlers answer from the typed fixtures in `../factories`, so every response is
 * checked against `@scholarbot/api-client` wire types at compile time and the
 * mocks cannot drift from the contract (FRONTEND_ARCHITECTURE.md §14).
 *
 * ```ts
 * const server = setupServer(...handlers)
 * ```
 */

import { http, HttpResponse, type ResponseResolver } from 'msw'

import { envelope, jsonResponse, noContent, paginated, problemResponse } from './envelope'
import * as fixtures from '../factories'

/**
 * Optional per-handler failure switch for failure-path tests.
 *
 * Setting `failWith` makes the next guarded request fail without rewriting the
 * handler list (an auth failure, a quota error, a 500...).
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

    return jsonResponse(respond())
  }
}

export const handlers = [
  // ---- auth and me -------------------------------------------------------
  http.post('*/api/v1/auth/telegram-webapp', () =>
    jsonResponse(
      envelope({
        access_token: 'mock-access-token',
        token_type: 'Bearer',
        expires_in: 3600,
      }),
    ),
  ),
  http.get(
    '*/api/v1/auth/me',
    guarded(() => envelope(fixtures.me)),
  ),
  http.post('*/api/v1/auth/logout', () => noContent()),

  http.get(
    '*/api/v1/me',
    guarded(() => envelope(fixtures.me)),
  ),
  http.get(
    '*/api/v1/me/subscription',
    guarded(() => envelope(fixtures.subscription)),
  ),
  http.get(
    '*/api/v1/me/entitlements',
    guarded(() => envelope(fixtures.entitlements)),
  ),
  http.get(
    '*/api/v1/me/usage',
    guarded(() => envelope(fixtures.usage)),
  ),

  // ---- catalog -----------------------------------------------------------
  http.get(
    '*/api/v1/catalog/grades',
    guarded(() => envelope(fixtures.grades)),
  ),
  http.get(
    '*/api/v1/catalog/subjects',
    guarded(() => envelope(fixtures.subjects)),
  ),
  http.get(
    '*/api/v1/catalog/chapters',
    guarded(() => envelope(fixtures.chapters)),
  ),
  http.get(
    '*/api/v1/catalog/lessons',
    guarded(() => paginated(fixtures.lessons, fixtures.meta)),
  ),
  http.get('*/api/v1/catalog/lessons/:id', ({ params }) => {
    if (mockState.failWith) {
      const { status, code, message } = mockState.failWith
      return problemResponse(status, code, message)
    }
    if (params.id !== fixtures.lessonDetail.public_id) {
      return problemResponse(404, 'not_found', 'Lesson not found')
    }
    return jsonResponse(envelope(fixtures.lessonDetail))
  }),

  // ---- plans, orders, subscriptions -------------------------------------
  http.get(
    '*/api/v1/plans',
    guarded(() => envelope(fixtures.plans)),
  ),
  http.post(
    '*/api/v1/orders',
    guarded(() => envelope(fixtures.order)),
  ),
  http.get('*/api/v1/orders/:id', ({ params }) => {
    if (params.id !== fixtures.order.public_id) {
      return problemResponse(404, 'not_found', 'Order not found')
    }
    return jsonResponse(envelope(fixtures.order))
  }),
  http.post(
    '*/api/v1/subscriptions/cancel',
    guarded(() => envelope(fixtures.subscription)),
  ),

  // ---- AI tutor ----------------------------------------------------------
  http.post(
    '*/api/v1/tutor/ask',
    guarded(() => envelope(fixtures.tutorAnswer)),
  ),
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
    jsonResponse(
      envelope({
        message_id: fixtures.tutorAnswer.message_id,
        rating: 1 as const,
        comment: null,
        created_at: '2025-01-15T10:06:00Z',
      }),
    ),
  ),

  // ---- admin: users ------------------------------------------------------
  http.get(
    '*/api/v1/admin/users',
    guarded(() => paginated(fixtures.adminUsers, fixtures.meta)),
  ),
  http.get('*/api/v1/admin/users/:id', ({ params }) => {
    if (params.id !== fixtures.adminUserDetail.public_id) {
      return problemResponse(404, 'not_found', 'User not found')
    }
    return jsonResponse(envelope(fixtures.adminUserDetail))
  }),
  http.patch('*/api/v1/admin/users/:id', () =>
    jsonResponse(envelope({ ...fixtures.adminUser, role: 'staff' as const })),
  ),

  // ---- admin: subscriptions ---------------------------------------------
  http.get(
    '*/api/v1/admin/subscriptions',
    guarded(() => paginated([fixtures.adminSubscription], fixtures.meta)),
  ),
  http.get(
    '*/api/v1/admin/subscriptions/:id',
    guarded(() => envelope(fixtures.adminSubscription)),
  ),
  http.post('*/api/v1/admin/subscriptions/:id/activate', () =>
    jsonResponse(envelope(fixtures.adminSubscription)),
  ),
  http.post('*/api/v1/admin/subscriptions/:id/cancel', () =>
    jsonResponse(envelope({ ...fixtures.adminSubscription, cancel_at_period_end: true })),
  ),

  // ---- admin: orders and payments ---------------------------------------
  http.get(
    '*/api/v1/admin/orders',
    guarded(() => paginated([fixtures.adminOrder], fixtures.meta)),
  ),
  http.get('*/api/v1/admin/orders/:id', ({ params }) => {
    if (params.id !== fixtures.adminOrderDetail.public_id) {
      return problemResponse(404, 'not_found', 'Order not found')
    }
    return jsonResponse(envelope(fixtures.adminOrderDetail))
  }),
  http.post('*/api/v1/admin/orders/:id/refund', () => jsonResponse(envelope(fixtures.refund))),
  http.get(
    '*/api/v1/admin/payments',
    guarded(() => paginated([fixtures.adminPayment], fixtures.meta)),
  ),

  // ---- admin: ingestion --------------------------------------------------
  http.get(
    '*/api/v1/admin/ingestion-runs',
    guarded(() => paginated([fixtures.ingestionRun], fixtures.meta)),
  ),
  http.get(
    '*/api/v1/admin/ingestion-runs/:id',
    guarded(() => envelope(fixtures.ingestionRunDetail)),
  ),

  // ---- admin: lessons ----------------------------------------------------
  http.get(
    '*/api/v1/admin/lessons',
    guarded(() => paginated(fixtures.lessons, fixtures.meta)),
  ),
  http.get('*/api/v1/admin/lessons/:id', ({ params }) => {
    if (params.id !== fixtures.lessonDetail.public_id) {
      return problemResponse(404, 'not_found', 'Lesson not found')
    }
    return jsonResponse(envelope(fixtures.lessonDetail))
  }),
  http.post('*/api/v1/admin/lessons/:id/review', () =>
    jsonResponse(envelope({ ...fixtures.lesson, status: 'review' as const })),
  ),
  http.post('*/api/v1/admin/lessons/:id/publish', () =>
    jsonResponse(
      envelope({
        ...fixtures.lesson,
        status: 'published' as const,
        published_at: '2025-01-15T12:00:00Z',
      }),
    ),
  ),

  // ---- admin: channel posts ---------------------------------------------
  http.get(
    '*/api/v1/admin/channel-posts',
    guarded(() => paginated([fixtures.channelPost], fixtures.meta)),
  ),
  http.post('*/api/v1/admin/channel-posts', () => jsonResponse(envelope(fixtures.channelPost))),
  http.post('*/api/v1/admin/channel-posts/:id/dispatch', () =>
    jsonResponse(envelope({ ...fixtures.channelPost, status: 'dispatched' as const })),
  ),

  // ---- admin: llm requests, feedback, audit log -------------------------
  http.get(
    '*/api/v1/admin/llm-requests',
    guarded(() => paginated([fixtures.llmRequestLog], fixtures.meta)),
  ),
  http.get(
    '*/api/v1/admin/feedback',
    guarded(() => paginated([fixtures.feedbackRow], fixtures.meta)),
  ),
  http.get(
    '*/api/v1/admin/audit-logs',
    guarded(() => paginated(fixtures.auditLogs, fixtures.meta)),
  ),
]

/** Reset mutable mock state between tests. */
export function resetMockState(): void {
  mockState.failWith = null
}
