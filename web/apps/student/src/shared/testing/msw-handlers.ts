import { HttpResponse, http } from 'msw'

import type {
  Order,
  Plan,
  ProgressSummary,
  Subscription,
  TutorAnswer,
  UsageSummary,
} from '@scholarbot/api-client'

/**
 * MSW handlers for component/integration tests, shaped exactly like the backend
 * (string ids, integer minor units, `{ data }` envelope).
 */

export const TEST_API_BASE = 'http://127.0.0.1:9999/api/v1'

export const planFixture: Plan = {
  id: '2',
  code: 'pro',
  name_km: 'ប្រូ',
  name_en: 'Pro',
  tier: 'pro',
  prices: [{ id: '2', currency: 'USD', amount_minor: 300, interval: 'month', interval_count: 1 }],
  entitlements: {
    limits: { ai_questions_per_day: 20 },
    flags: { channel_access: true },
    scopes: { lesson_access: 'full' },
    status: 'plan_default',
  },
}

export const orderFixture: Order = {
  order_public_id: '01JD8Z3K9M2Q7R5T6V8W0X1Y2Z',
  status: 'awaiting_payment',
  currency: 'USD',
  amount_minor: 300,
  expires_at: '2026-01-01T00:15:00Z',
  provider: 'bakong',
}

export const subscriptionFixture: Subscription = {
  public_id: '01SUBACTIVE000000000000000',
  plan_id: '2',
  plan_price_id: '2',
  status: 'active',
  current_period_start: '2026-01-01T00:00:00Z',
  current_period_end: '2026-02-01T00:00:00Z',
  cancel_at_period_end: false,
  grace_until: null,
}

export const usageFixture: UsageSummary = {
  key: 'ai_questions_per_day',
  limit: 20,
  used: 2,
  remaining: 18,
}

export const progressFixture: ProgressSummary = {
  completed: 1,
  total: 2,
  percent: 50,
  subjects: [],
  continue: null,
  completed_lesson_ids: ['6'],
}

export const tutorAnswerFixture: TutorAnswer = {
  conversation_id: '01CONVERSATION000000000001',
  message_id: '501',
  content: 'ចម្លើយខ្លី។',
  sources: [{ lesson_id: '6', section_id: null, lesson_title: 'មេរៀនទី១', score: 0.9 }],
  quota: usageFixture,
  refused: false,
  degraded: false,
}

function envelope<T>(data: T): { data: T } {
  return { data }
}

export function problemResponse(code: string, message: string, status: number): Response {
  return HttpResponse.json({ error: { code, message, details: null } }, { status })
}

export const handlers = [
  http.get(`${TEST_API_BASE}/plans`, () => HttpResponse.json(envelope([planFixture]))),
  http.get(`${TEST_API_BASE}/orders/:id`, () => HttpResponse.json(envelope(orderFixture))),
  http.get(`${TEST_API_BASE}/me/subscription`, () =>
    HttpResponse.json(envelope(subscriptionFixture)),
  ),
  http.get(`${TEST_API_BASE}/me/progress`, () => HttpResponse.json(envelope(progressFixture))),
  http.get(`${TEST_API_BASE}/tutor/usage`, () => HttpResponse.json(envelope(usageFixture))),
  http.post(`${TEST_API_BASE}/tutor/ask`, () => HttpResponse.json(envelope(tutorAnswerFixture))),
]
