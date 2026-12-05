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

describe('MSW handlers', () => {
  it('serves the current user from fixtures', async () => {
    const me = await api.me.get()

    expect(me.user.public_id).toBe(fixtures.user.public_id)
    expect(me.entitlements).toEqual(fixtures.entitlements)
    expect(me.subscription?.status).toBe('active')
  })

  it('answers with the { data, meta } envelope on a list endpoint', async () => {
    const response = await fetch(`${BASE}/catalog/lessons`)
    const body = (await response.json()) as Record<string, unknown>

    expect(response.ok).toBe(true)
    expect(Object.keys(body).sort()).toEqual(['data', 'meta'])
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.meta).toEqual(fixtures.meta)
  })

  it('serves paginated catalog lessons', async () => {
    const page = await api.catalog.lessons({ grade_id: fixtures.grade.public_id })

    expect(page.data).toHaveLength(fixtures.lessons.length)
    expect(page.meta.total).toBe(fixtures.meta.total)
    expect(page.data[0]?.title_km).toBe(fixtures.lesson.title_km)
  })

  it('serves a lesson detail with sections', async () => {
    const detail = await api.catalog.lesson(fixtures.lessonDetail.public_id)

    expect(detail.sections).toHaveLength(fixtures.lessonSections.length)
    expect(detail.sections[0]?.kind).toBe('text')
  })

  it('returns a 404 problem for an unknown lesson', async () => {
    const error = await api.catalog.lesson('lsn_missing').catch((caught: unknown) => caught)

    expect(isApiError(error)).toBe(true)
    expect(error).toMatchObject({ status: 404, code: 'not_found' })
  })

  it('serves admin lists', async () => {
    const users = await api.admin.users.list()
    const orders = await api.admin.orders.list()
    const payments = await api.admin.payments.list()
    const runs = await api.admin.ingestionRuns.list()
    const llm = await api.admin.llmRequests.list()
    const feedback = await api.admin.feedback.list()

    expect(users.data[0]?.public_id).toBe(fixtures.adminUser.public_id)
    expect(orders.data[0]?.status).toBe('paid')
    expect(payments.data[0]?.provider).toBe('aba')
    expect(runs.data[0]?.items_total).toBe(10)
    expect(llm.data[0]?.tokens_in).toBe(1200)
    expect(feedback.data[0]?.rating).toBe(1)
  })

  it('serves the audit log', async () => {
    const logs = await api.admin.auditLogs.list({ action: 'order.refund' })

    expect(logs.data[0]?.action).toBe('order.refund')
    expect(logs.data[0]?.subject_type).toBe('order')
  })

  it('serves an order detail with payments and refunds', async () => {
    const detail = await api.admin.orders.get(fixtures.adminOrder.public_id)

    expect(detail.payments).toHaveLength(1)
    expect(detail.payments[0]?.provider_ref).toBe('ABA-2025-000123')
    expect(detail.refunds[0]?.reason).toContain('Duplicate charge')
  })

  it('serves an ingestion run detail with items', async () => {
    const detail = await api.admin.ingestionRuns.get(fixtures.ingestionRun.public_id)

    expect(detail.items).toHaveLength(2)
    expect(detail.items[1]?.status).toBe('failed')
  })

  it('serves an admin lesson detail with sections', async () => {
    const detail = await api.admin.lessons.get(fixtures.lessonDetail.public_id)

    expect(detail.sections).toHaveLength(fixtures.lessonSections.length)
    expect(detail.sections[0]?.kind).toBe('text')
  })

  it('404s an unknown admin lesson', async () => {
    const error = await api.admin.lessons.get('lsn_missing').catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 404, code: 'not_found' })
  })

  it('performs admin mutations', async () => {
    await expect(
      api.admin.subscriptions.activate('sub_1', { plan_id: 'pln_1', reason: 'manual' }),
    ).resolves.toMatchObject({ public_id: fixtures.adminSubscription.public_id })

    await expect(api.admin.orders.refund('ord_1', { reason: 'duplicate' })).resolves.toMatchObject({
      status: 'succeeded',
    })

    await expect(api.admin.lessons.publish('lsn_1', { reason: 'ok' })).resolves.toMatchObject({
      status: 'published',
    })

    await expect(api.admin.channelPosts.dispatch('chp_1')).resolves.toMatchObject({
      status: 'dispatched',
    })
  })

  it('streams tutor answers over SSE', async () => {
    const types: string[] = []
    const answer = await api.tutor.streamAnswer({ question: 'សួរចម្លើយ' }, (event) => {
      types.push(event.type)
    })

    expect(types).toEqual(['start', 'delta', 'delta', 'sources', 'done'])
    expect(answer.message_id).toBe(fixtures.tutorAnswer.message_id)
  })

  it('can be switched to a failure response with mockState', async () => {
    mockState.failWith = { status: 429, code: 'quota_exceeded', message: 'Daily limit reached' }

    const error = await api.me.get().catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 429, code: 'quota_exceeded' })
  })
})
