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
        // safe-anything:ignore secret.hardcoded-password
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
    '*/api/v1/me/progress',
    guarded(() => envelope(fixtures.progressSummary)),
  ),
  http.post('*/api/v1/me/lessons/:id/open', () => noContent()),
  http.post('*/api/v1/me/lessons/:id/complete', ({ params }) =>
    jsonResponse(
      envelope({
        lesson_id: String(params.id),
        last_opened_at: '2025-01-15T09:30:00Z',
        completed_at: '2025-01-15T09:45:00Z',
      }),
    ),
  ),

  // ---- catalog -----------------------------------------------------------
  http.get(
    '*/api/v1/grades',
    guarded(() => envelope(fixtures.grades)),
  ),
  http.get(
    '*/api/v1/subjects',
    guarded(() => envelope(fixtures.subjects)),
  ),
  http.get(
    '*/api/v1/chapters',
    guarded(() => envelope(fixtures.chapters)),
  ),
  http.get(
    '*/api/v1/lessons',
    guarded(() => paginated(fixtures.lessons, fixtures.meta)),
  ),
  http.get('*/api/v1/lessons/:id', ({ params }) => {
    if (mockState.failWith) {
      const { status, code, message } = mockState.failWith
      return problemResponse(status, code, message)
    }
    if (params.id !== fixtures.lessonDetail.id) {
      return problemResponse(404, 'not_found', 'Lesson not found')
    }
    return jsonResponse(envelope(fixtures.lessonDetail))
  }),

  // ---- plans, orders, subscriptions -------------------------------------
  http.get(
    '*/api/v1/plans',
    guarded(() => envelope(fixtures.plans)),
  ),
  http.post('*/api/v1/orders', () => HttpResponse.json(envelope(fixtures.checkout), { status: 201 })),
  http.get('*/api/v1/orders/:id', ({ params }) => {
    if (params.id !== fixtures.order.order_public_id) {
      return problemResponse(404, 'not_found', 'Order not found')
    }
    return jsonResponse(envelope(fixtures.order))
  }),
  http.delete('*/api/v1/orders/:id', () => noContent()),
  http.post(
    '*/api/v1/me/subscription/cancel',
    guarded(() => envelope({ ...fixtures.subscription, cancel_at_period_end: true })),
  ),

  // ---- AI tutor ----------------------------------------------------------
  http.get(
    '*/api/v1/tutor/usage',
    guarded(() => envelope(fixtures.usage)),
  ),
  http.post(
    '*/api/v1/tutor/ask',
    guarded(() => envelope(fixtures.tutorAnswer)),
  ),
  http.post('*/api/v1/tutor/stream', () => {
    const answer = fixtures.tutorAnswer
    const frames = [
      { type: 'sources', data: answer.sources },
      { type: 'quota', data: answer.quota },
      { type: 'delta', content: answer.content },
      {
        type: 'done',
        data: {
          conversation_id: answer.conversation_id,
          message_id: answer.message_id,
          refused: answer.refused,
          degraded: answer.degraded,
        },
      },
    ]

    const body = frames
      .map((frame) => `event: ${frame.type}\ndata: ${JSON.stringify(frame)}\n\n`)
      .join('')

    return new HttpResponse(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }),

  // ---- feedback ----------------------------------------------------------
  http.post('*/api/v1/tutor/messages/:id/feedback', () => noContent()),

  // ---- admin (/admin/v1) -----------------------------------------------
  http.get('*/admin/v1/overview', guarded(() => envelope(fixtures.adminOverview))),
  http.get(
    '*/admin/v1/users',
    guarded(() => paginated(fixtures.adminUsers, fixtures.meta)),
  ),
  http.get('*/admin/v1/users/:id', ({ params }) => {
    const user = fixtures.adminUsers.find((u) => u.public_id === params.id)
    return user
      ? jsonResponse(envelope(user))
      : problemResponse(404, 'not_found', 'User not found')
  }),
  http.put('*/admin/v1/users/:id/roles/:role', () => noContent()),
  http.delete('*/admin/v1/users/:id/roles/:role', () => noContent()),

  http.get(
    '*/admin/v1/subscriptions',
    guarded(() => paginated([fixtures.adminSubscription], fixtures.meta)),
  ),
  http.post('*/admin/v1/subscriptions/:id/activate', () =>
    jsonResponse(envelope(fixtures.adminSubscription)),
  ),
  http.post('*/admin/v1/subscriptions/:id/cancel', () =>
    jsonResponse(envelope({ ...fixtures.adminSubscription, cancel_at_period_end: true })),
  ),

  http.get(
    '*/admin/v1/orders',
    guarded(() => paginated([fixtures.adminOrder], fixtures.meta)),
  ),
  http.get('*/admin/v1/orders/:id', ({ params }) => {
    if (params.id !== fixtures.adminOrderDetail.order_public_id) {
      return problemResponse(404, 'not_found', 'Order not found')
    }
    return jsonResponse(envelope(fixtures.adminOrderDetail))
  }),
  http.post('*/admin/v1/orders/:id/refund', () => jsonResponse(envelope(fixtures.refund))),

  http.get(
    '*/admin/v1/ingestion-runs',
    guarded(() => paginated([fixtures.ingestionRun], fixtures.meta)),
  ),
  http.get(
    '*/admin/v1/ingestion-runs/:id',
    guarded(() => envelope(fixtures.ingestionRunDetail)),
  ),

  http.get(
    '*/admin/v1/lessons',
    guarded(() => paginated(fixtures.adminLessons, fixtures.meta)),
  ),
  http.get('*/admin/v1/lessons/:id', ({ params }) => {
    if (params.id !== fixtures.adminLessonDetail.id) {
      return problemResponse(404, 'not_found', 'Lesson not found')
    }
    return jsonResponse(envelope(fixtures.adminLessonDetail))
  }),
  http.post('*/admin/v1/lessons/:id/review', () => noContent()),

  http.get(
    '*/admin/v1/channel-posts',
    guarded(() => paginated([fixtures.channelPost], fixtures.meta)),
  ),
  http.get(
    '*/admin/v1/llm/requests',
    guarded(() => paginated([fixtures.llmRequestLog], fixtures.meta)),
  ),
  http.get(
    '*/admin/v1/llm/feedback',
    guarded(() => paginated([fixtures.feedbackRow], fixtures.meta)),
  ),
  http.get(
    '*/admin/v1/audit-logs',
    guarded(() => paginated(fixtures.auditLogs, fixtures.meta)),
  ),
]

/** Reset mutable mock state between tests. */
export function resetMockState(): void {
  mockState.failWith = null
}
