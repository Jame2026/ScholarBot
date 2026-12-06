import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createApiClient, isApiError } from '@scholarbot/api-client'

import * as fixtures from '../factories'
import { handlers, mockState, resetMockState } from './handlers'

const server = setupServer(...handlers)

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  resetMockState()
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

// Node's fetch requires an absolute URL; MSW matches handlers by pathname.
const BASE = 'http://localhost/api/v1'
const api = createApiClient({ baseUrl: BASE })
const admin = createApiClient({ baseUrl: 'http://localhost/admin/v1' })

describe('MSW handlers', () => {
  it('serves the current user from fixtures', async () => {
    const me = await api.me.get()
    const entitlements = await api.me.entitlements()
    const subscription = await api.me.subscription()

    expect(me.public_id).toBe(fixtures.user.public_id)
    expect(entitlements).toEqual(fixtures.entitlements)
    expect(subscription?.status).toBe('active')
  })

  it('serves own progress and records lesson opens and completions', async () => {
    const summary = await api.me.progress()

    expect(summary.percent).toBe(75)
    expect(summary.continue?.lesson_id).toBe(fixtures.lesson.id)
    await expect(api.me.openLesson('42')).resolves.toBeUndefined()
    await expect(api.me.completeLesson('42')).resolves.toMatchObject({ lesson_id: '42' })
  })

  it('serves a KHQR checkout and its status', async () => {
    const checkout = await api.orders.create({ plan_price_id: 4 })
    const status = await api.orders.get(checkout.order_public_id)

    expect(checkout.qr_payload).toBeTruthy()
    expect(status.status).toBe('awaiting_payment')
  })

  it('answers with the { data, meta } envelope on a list endpoint', async () => {
    const response = await fetch(`${BASE}/lessons`)
    const body = (await response.json()) as Record<string, unknown>

    expect(response.ok).toBe(true)
    expect(Object.keys(body).sort()).toEqual(['data', 'meta'])
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.meta).toEqual(fixtures.meta)
  })

  it('serves paginated catalog lessons', async () => {
    const page = await api.catalog.lessons({ grade_id: fixtures.grade.id })

    expect(page.data).toHaveLength(fixtures.lessons.length)
    expect(page.meta.total).toBe(fixtures.meta.total)
    expect(page.data[1]?.title_km).toBe(fixtures.lesson.title_km)
  })

  it('serves a lesson detail with sections', async () => {
    const detail = await api.catalog.lesson(fixtures.lessonDetail.id)

    expect(detail.sections).toHaveLength(fixtures.lessonSections.length)
    expect(detail.sections[0]?.type).toBe('text')
  })

  it('returns a 404 problem for an unknown lesson', async () => {
    const error = await api.catalog.lesson('lsn_missing').catch((caught: unknown) => caught)

    expect(isApiError(error)).toBe(true)
    expect(error).toMatchObject({ status: 404, code: 'not_found' })
  })

  it('serves admin lists', async () => {
    const users = await admin.admin.users.list()
    const orders = await admin.admin.orders.list()
    const runs = await admin.admin.ingestionRuns.list()
    const llm = await admin.admin.llmRequests.list()
    const feedback = await admin.admin.feedback.list()

    expect(users.data[0]?.public_id).toBe(fixtures.adminUser.public_id)
    expect(orders.data[0]?.status).toBe('paid')
    expect(runs.data[0]?.documents_seen).toBe(10)
    expect(llm.data[0]?.input_tokens).toBe(1200)
    expect(feedback.data[0]?.rating).toBe('up')
  })

  it('serves the dashboard overview', async () => {
    const overview = await admin.admin.overview.get()

    expect(overview.catalog.draft_lessons).toBe(6)
    expect(overview.recent_audit_logs).toHaveLength(1)
  })

  it('serves the audit log', async () => {
    const logs = await admin.admin.auditLogs.list({ action: 'order.refunded' })

    expect(logs.data[0]?.action).toBe('order.refunded')
    expect(logs.data[0]?.subject_type).toBe('order')
  })

  it('serves an order detail with payments and refunds', async () => {
    const detail = await admin.admin.orders.get(fixtures.adminOrder.order_public_id)

    expect(detail.payments).toHaveLength(1)
    expect(detail.payments[0]?.provider_ref).toBe('khqr_99481203')
    expect(detail.refunds[0]?.reason).toContain('Duplicate charge')
  })

  it('serves an ingestion run detail with items', async () => {
    const detail = await admin.admin.ingestionRuns.get(fixtures.ingestionRun.id)

    expect(detail.run.status).toBe('partial')
    expect(detail.items).toHaveLength(2)
    expect(detail.items[1]?.status).toBe('skipped')
  })

  it('serves an admin lesson detail with sections', async () => {
    const detail = await admin.admin.lessons.get(fixtures.adminLessonDetail.id)

    expect(detail.sections).toHaveLength(2)
    expect(detail.sections[0]?.type).toBe('text')
  })

  it('404s an unknown admin lesson', async () => {
    const error = await admin.admin.lessons.get('999').catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 404, code: 'not_found' })
  })

  it('performs admin mutations', async () => {
    await expect(
      admin.admin.subscriptions.activate('sub_1', { reason: 'manual payment' }),
    ).resolves.toMatchObject({ public_id: fixtures.adminSubscription.public_id })

    await expect(
      admin.admin.orders.refund('ord_1', { amount_minor: 300, reason: 'duplicate' }),
    ).resolves.toMatchObject({ status: 'succeeded' })

    await expect(
      admin.admin.lessons.review('1', { publish: true, reason: 'checked formulas' }),
    ).resolves.toBeUndefined()

    await expect(
      admin.admin.users.grantRole(fixtures.adminUser.public_id, 'support', { reason: 'new hire' }),
    ).resolves.toBeUndefined()
  })

  it('streams tutor answers over SSE', async () => {
    const types: string[] = []
    const answer = await api.tutor.streamAnswer({ question: 'សួរចម្លើយ' }, (event) => {
      types.push(event.type)
    })

    expect(types).toEqual(['sources', 'quota', 'delta', 'done'])
    expect(answer).toEqual(fixtures.tutorAnswer)
  })

  it('can be switched to a failure response with mockState', async () => {
    mockState.failWith = { status: 429, code: 'quota_exceeded', message: 'Daily limit reached' }

    const error = await api.me.get().catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 429, code: 'quota_exceeded' })
  })
})
