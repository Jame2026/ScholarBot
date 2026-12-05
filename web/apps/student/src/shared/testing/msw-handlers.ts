import { HttpResponse, http } from 'msw'

import type { Order, Plan, Subscription, TutorAnswer, UsageSummary } from '@scholarbot/api-client'

/**
 * MSW handlers for unit tests.
 *
 * Fixtures are typed with `@scholarbot/api-client` types, so a change to the API
 * contract breaks compilation here instead of silently drifting in a test
 * (FRONTEND_ARCHITECTURE.md §14).
 */

export const TEST_API_BASE = 'http://127.0.0.1:9999/api/v1'

export const planFixture: Plan = {
  public_id: 'plan_1',
  code: 'premium',
  name_km: 'គម្រោងពិសេស',
  name_en: 'Premium',
  description_km: null,
  description_en: null,
  days: 30,
  is_active: true,
  prices: [
    {
      public_id: 'price_1',
      plan_id: 'plan_1',
      currency: 'USD',
      amount_minor: '499',
      is_active: true,
    },
  ],
  entitlements: { ai_questions_per_day: 30 },
}

export const orderFixture: Order = {
  public_id: 'order_1',
  plan_id: 'plan_1',
  currency: 'USD',
  amount_minor: '499',
  status: 'pending',
  payment_url: 'https://gateway.example/pay/order_1',
  qr_string: '00020101021229300012',
  expires_at: '2026-01-01T00:15:00Z',
  created_at: '2026-01-01T00:00:00Z',
  paid_at: null,
}

export const subscriptionFixture: Subscription = {
  public_id: 'sub_1',
  user_id: 'user_1',
  plan_id: 'plan_1',
  plan_code: 'premium',
  status: 'active',
  started_at: '2026-01-01T00:00:00Z',
  current_period_end: '2026-02-01T00:00:00Z',
  cancel_at_period_end: false,
}

export const usageFixture: UsageSummary = {
  period_start: '2026-01-01T00:00:00Z',
  period_end: '2026-01-02T00:00:00Z',
  tutor_questions_used: 2,
  tutor_questions_limit: 30,
  lessons_read: 4,
  lessons_read_limit: 100,
}

export const tutorAnswerFixture: TutorAnswer = {
  message_id: 'msg_1',
  answer_md: 'ចម្លើយខ្លី។',
  sources: [
    {
      lesson_id: 'lesson_1',
      lesson_title_km: 'មេរៀនទី១',
      lesson_title_en: 'Lesson 1',
      section_id: null,
      score: 0.9,
    },
  ],
  answered_at: '2026-01-01T00:00:00Z',
}

/** Envelope shape used by the backend for success responses. */
function envelope<T>(data: T): { data: T; meta: null } {
  return { data, meta: null }
}

/** Error response in the documented shape. */
export function problemResponse(code: string, message: string, status: number): Response {
  return HttpResponse.json({ error: { code, message, details: null } }, { status })
}

export const handlers = [
  http.get(`${TEST_API_BASE}/plans`, () => HttpResponse.json(envelope([planFixture]))),
  http.get(`${TEST_API_BASE}/orders/:id`, () => HttpResponse.json(envelope(orderFixture))),
  http.get(`${TEST_API_BASE}/me/subscription`, () =>
    HttpResponse.json(envelope(subscriptionFixture)),
  ),
  http.get(`${TEST_API_BASE}/me/usage`, () => HttpResponse.json(envelope(usageFixture))),
  http.post(`${TEST_API_BASE}/tutor/ask`, () => HttpResponse.json(envelope(tutorAnswerFixture))),
]
