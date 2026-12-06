import { describe, expect, it, vi } from 'vitest'

import { createApiClient, serializeQuery } from './fetcher'
import { ApiError, isApiError } from './errors'

/** Build a JSON `Response` the way the backend would answer. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** A fetch double that records calls and replays queued responses. */
function makeFetch(responses: Response[]) {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const queue = [...responses]

  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    const next = queue.shift()
    if (!next) throw new Error('fetch double ran out of responses')
    return next
  }) as unknown as typeof fetch

  return { fetchImpl, calls }
}

const BASE = 'https://api.example.com/api/v1'

describe('createApiClient — envelope unwrapping', () => {
  it('unwraps { data } for a single resource', async () => {
    const { fetchImpl } = makeFetch([jsonResponse({ data: { public_id: 'usr_1' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.get<{ public_id: string }>('/me')).resolves.toEqual({ public_id: 'usr_1' })
  })

  it('passes through a bare payload without an envelope', async () => {
    const { fetchImpl } = makeFetch([jsonResponse({ public_id: 'usr_1' })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.get<{ public_id: string }>('/me')).resolves.toEqual({ public_id: 'usr_1' })
  })

  it('returns undefined for 204 responses', async () => {
    const { fetchImpl } = makeFetch([new Response(null, { status: 204 })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.delete<void>('/auth/logout')).resolves.toBeUndefined()
  })

  it('keeps pagination metadata in getList', async () => {
    const meta = { page: 2, per_page: 20, total: 45, total_pages: 3 }
    const { fetchImpl } = makeFetch([jsonResponse({ data: [{ public_id: 'a' }], meta })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.getList<{ public_id: string }>('/catalog/lessons')).resolves.toEqual({
      data: [{ public_id: 'a' }],
      meta,
    })
  })

  it('defaults meta when a list response omits it', async () => {
    const { fetchImpl } = makeFetch([jsonResponse({ data: [{ id: 1 }, { id: 2 }] })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    const page = await api.getList<{ id: number }>('/catalog/lessons')
    expect(page.meta).toEqual({ page: 1, per_page: 2, total: 2, total_pages: 1 })
  })

  it('throws when a list response has no data field', async () => {
    const { fetchImpl } = makeFetch([jsonResponse({ items: [] })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.getList('/catalog/lessons')).rejects.toMatchObject({
      code: 'invalid_response',
    })
  })
})

describe('createApiClient — error mapping', () => {
  it('maps the error envelope to ApiError', async () => {
    const { fetchImpl } = makeFetch([
      jsonResponse(
        {
          error: { code: 'quota_exceeded', message: 'Daily limit reached', details: { limit: 50 } },
        },
        429,
      ),
    ])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    const error = await api.get('/tutor/ask').catch((caught: unknown) => caught)

    expect(isApiError(error)).toBe(true)
    const apiError = error as ApiError
    expect(apiError.status).toBe(429)
    expect(apiError.code).toBe('quota_exceeded')
    expect(apiError.message).toBe('Daily limit reached')
    expect(apiError.details).toEqual({ limit: 50 })
    expect(apiError.isAuthError).toBe(false)
    expect(apiError.isServerError).toBe(false)
  })

  it('flags auth errors', async () => {
    const { fetchImpl } = makeFetch([
      jsonResponse({ error: { code: 'unauthorized', message: 'Sign in required' } }, 401),
    ])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.me.get()).rejects.toSatisfy((error: unknown) => {
      return isApiError(error) && error.isAuthError && error.status === 401
    })
  })

  it('maps a non-JSON error body to an http_N code', async () => {
    const { fetchImpl } = makeFetch([new Response('<html>Bad Gateway</html>', { status: 502 })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.get('/me')).rejects.toMatchObject({
      status: 502,
      code: 'http_502',
    })
  })

  it('maps a transport failure to status 0 / network_error', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.get('/me')).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    })
  })

  it('rethrows aborts so callers can cancel silently', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('Aborted', 'AbortError')
    }) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.get('/me')).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('propagates the x-request-id onto the error', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { code: 'boom', message: 'Boom' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'x-request-id': 'req_abc123' },
        }),
    ) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    const error = await api.get('/me').catch((caught: unknown) => caught)

    expect(isApiError(error)).toBe(true)
    expect((error as ApiError).requestId).toBe('req_abc123')
  })

  it('exposes isApiError as a narrowing guard', () => {
    expect(isApiError(new ApiError(400, 'validation_error', 'bad'))).toBe(true)
    expect(isApiError(new Error('plain'))).toBe(false)
    expect(isApiError(null)).toBe(false)
    expect(isApiError({ status: 400, code: 'x' })).toBe(false)
  })
})

describe('serializeQuery', () => {
  it('serializes snake_case keys', () => {
    expect(serializeQuery({ grade_id: 'grd_12', per_page: 20 })).toBe(
      '?grade_id=grd_12&per_page=20',
    )
  })

  it('omits null, undefined, and empty strings', () => {
    expect(serializeQuery({ page: 1, q: '', status: undefined, sort: null })).toBe('?page=1')
  })

  it('repeats array values', () => {
    expect(serializeQuery({ status: ['paid', 'pending'] })).toBe('?status=paid&status=pending')
  })

  it('stringifies booleans and bigints', () => {
    expect(serializeQuery({ active: true, total: 100n })).toBe('?active=true&total=100')
  })

  it('returns an empty string when nothing is set', () => {
    expect(serializeQuery({})).toBe('')
  })
})

describe('createApiClient — query serialization', () => {
  it('puts admin list params on the URL as snake_case', async () => {
    const { fetchImpl, calls } = makeFetch([
      jsonResponse({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } }),
    ])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.admin.orders.list({
      page: 2,
      per_page: 50,
      q: 'ord_1',
      status: 'paid',
      sort: 'created_at',
      direction: 'desc',
    })

    const url = calls[0]?.url ?? ''
    expect(url).toContain('page=2')
    expect(url).toContain('per_page=50')
    expect(url).toContain('q=ord_1')
    expect(url).toContain('status=paid')
    expect(url).toContain('sort=created_at')
    expect(url).toContain('direction=desc')
  })

  it('forwards the role filter for admin user lists', async () => {
    const { fetchImpl, calls } = makeFetch([
      jsonResponse({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } }),
    ])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.admin.users.list({ role: 'staff', status: 'active' })

    const url = calls[0]?.url ?? ''
    expect(url).toContain('role=staff')
    expect(url).toContain('status=active')
  })

  it('serializes nested resource queries', async () => {
    const { fetchImpl, calls } = makeFetch([
      jsonResponse({ data: [] }),
      jsonResponse({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } }),
    ])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.catalog.subjects('grd_012')
    expect(calls[0]?.url).toBe(`${BASE}/catalog/subjects?grade_id=grd_012`)

    await api.catalog.lessons({ chapter_id: 'chp_1', page: 1 })
    expect(calls[1]?.url).toBe(`${BASE}/catalog/lessons?chapter_id=chp_1&page=1`)
  })

  it('joins baseUrl and path without duplicate slashes', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: {} }), jsonResponse({ data: {} })])
    const api = createApiClient({ baseUrl: 'https://api.example.com/api/v1/', fetchImpl })

    await api.get('/me')
    await api.get('me')
    expect(calls[0]?.url).toBe('https://api.example.com/api/v1/me')
    expect(calls[1]?.url).toBe('https://api.example.com/api/v1/me')
  })
})

describe('createApiClient — auth and headers', () => {
  it('attaches the bearer token from getToken', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: {} })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl, getToken: () => 'tok_123' })

    await api.get('/me')

    const headers = calls[0]?.init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer tok_123')
  })

  it('awaits an async token getter', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: {} })])
    const api = createApiClient({
      baseUrl: BASE,
      fetchImpl,
      getToken: async () => 'tok_async',
    })

    await api.get('/me')

    const headers = calls[0]?.init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer tok_async')
  })

  it('omits Authorization when the token is null', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: {} })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl, getToken: () => null })

    await api.get('/me')

    const headers = calls[0]?.init?.headers as Record<string, string>
    expect(headers.Authorization).toBeUndefined()
  })

  it('merges base headers and sends JSON for bodies', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: {} })])
    const api = createApiClient({
      baseUrl: BASE,
      fetchImpl,
      headers: { 'X-App': 'scholarbot' },
    })

    await api.post('/tutor/ask', { question: 'hi' })

    const init = calls[0]?.init
    const headers = init?.headers as Record<string, string>
    expect(headers['X-App']).toBe('scholarbot')
    expect(headers['Content-Type']).toBe('application/json')
    expect(init?.body).toBe(JSON.stringify({ question: 'hi' }))
  })

  it('sends an Idempotency-Key when creating an order', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { public_id: 'ord_1' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.orders.create({ plan_id: 'pln_premium', currency: 'USD' })

    const headers = calls[0]?.init?.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBeTruthy()
    expect(calls[0]?.init?.method).toBe('POST')
  })

  it('gives different orders different idempotency keys', async () => {
    const { fetchImpl, calls } = makeFetch([
      jsonResponse({ data: { public_id: 'ord_1' } }),
      jsonResponse({ data: { public_id: 'ord_2' } }),
    ])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.orders.create({ plan_id: 'pln_premium', currency: 'USD' })
    await api.orders.create({ plan_id: 'pln_premium', currency: 'USD' })

    const first = (calls[0]?.init?.headers as Record<string, string>)['Idempotency-Key']
    const second = (calls[1]?.init?.headers as Record<string, string>)['Idempotency-Key']
    expect(first).toContain('order-pln_premium-USD-')
    expect(first).not.toBe(second)
  })

  it('sends telegram initData as snake_case body', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { access_token: 'tok' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.auth.telegramWebApp('query_id=abc&hash=def')

    expect(calls[0]?.init?.body).toBe(JSON.stringify({ init_data: 'query_id=abc&hash=def' }))
  })
})

describe('createApiClient — resource namespaces', () => {
  it('builds catalog lesson paths with encoded ids', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { public_id: 'lsn_1' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.catalog.lesson('lsn/with spaces')

    expect(calls[0]?.url).toBe(`${BASE}/catalog/lessons/lsn%2Fwith%20spaces`)
  })

  it('builds admin paths and methods', async () => {
    const responses = Array.from({ length: 7 }, () => jsonResponse({ data: {} }))
    const { fetchImpl, calls } = makeFetch(responses)
    const ADMIN = 'https://api.example.com/admin/v1'
    const api = createApiClient({ baseUrl: ADMIN, fetchImpl })

    await api.admin.overview.get()
    await api.admin.users.get('usr_1')
    await api.admin.users.grantRole('usr_1', 'content_editor', { reason: 'joins content team' })
    await api.admin.orders.refund('ord_1', { amount_minor: 300, reason: 'duplicate' })
    await api.admin.subscriptions.activate('sub_1', { reason: 'manual payment' })
    await api.admin.lessons.review('lsn_1', { publish: true, reason: 'approved' })
    await api.admin.llmRequests.list()

    expect(calls.map((call) => [call.init?.method, call.url])).toEqual([
      ['GET', `${ADMIN}/overview`],
      ['GET', `${ADMIN}/users/usr_1`],
      ['PUT', `${ADMIN}/users/usr_1/roles/content_editor`],
      ['POST', `${ADMIN}/orders/ord_1/refund`],
      ['POST', `${ADMIN}/subscriptions/sub_1/activate`],
      ['POST', `${ADMIN}/lessons/lsn_1/review`],
      ['GET', `${ADMIN}/llm/requests`],
    ])
  })

  it('builds the audit log list query', async () => {
    const { fetchImpl, calls } = makeFetch([
      jsonResponse({ data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } }),
    ])
    const api = createApiClient({ baseUrl: 'https://api.example.com/admin/v1', fetchImpl })

    await api.admin.auditLogs.list({ action: 'order.refund', subject_type: 'order' })

    const url = calls[0]?.url ?? ''
    expect(url).toContain('https://api.example.com/admin/v1/audit-logs?')
    expect(url).toContain('action=order.refund')
    expect(url).toContain('subject_type=order')
  })

  it('reads tutor usage through the tutor namespace', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { tutor_questions_used: 3 } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    const usage = await api.tutor.usage()

    expect(usage.tutor_questions_used).toBe(3)
    expect(calls[0]?.url).toBe(`${BASE}/me/usage`)
  })

  it('cancels the subscription behind an order', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { public_id: 'sub_1' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.orders.cancel()

    expect(calls[0]?.init?.method).toBe('POST')
    expect(calls[0]?.url).toBe(`${BASE}/subscriptions/cancel`)
  })

  it('sends the audit reason as the body of review and role revoke', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: {} }), jsonResponse({ data: {} })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.admin.lessons.review('lsn_1', { publish: false, reason: 'formula typo' })
    await api.admin.users.revokeRole('usr_1', 'support', { reason: 'left the team' })

    expect(calls[0]?.init?.body).toBe(JSON.stringify({ publish: false, reason: 'formula typo' }))
    expect(calls[1]?.init?.method).toBe('DELETE')
    expect(calls[1]?.url).toBe(`${BASE}/users/usr_1/roles/support`)
    expect(calls[1]?.init?.body).toBe(JSON.stringify({ reason: 'left the team' }))
  })

  it('sends feedback with an explicit rating', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { message_id: 'msg_1' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.feedback.send('msg_1', -1, 'Not clear')

    expect(calls[0]?.init?.method).toBe('POST')
    expect(calls[0]?.init?.body).toBe(
      JSON.stringify({ message_id: 'msg_1', rating: -1, comment: 'Not clear' }),
    )
  })

  it('omits the comment key when no comment is given', async () => {
    const { fetchImpl, calls } = makeFetch([jsonResponse({ data: { message_id: 'msg_1' } })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await api.feedback.send('msg_1', 1)

    expect(calls[0]?.init?.body).toBe(JSON.stringify({ message_id: 'msg_1', rating: 1 }))
  })

  it('logs out with POST and resolves void', async () => {
    const { fetchImpl, calls } = makeFetch([new Response(null, { status: 204 })])
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.auth.logout()).resolves.toBeUndefined()
    expect(calls[0]?.init?.method).toBe('POST')
    expect(calls[0]?.url).toBe(`${BASE}/auth/logout`)
  })
})

describe('createApiClient — SSE tutor stream', () => {
  it('parses frames and resolves the final answer', async () => {
    const body =
      'event: start\ndata: {"type":"start","message_id":"msg_1"}\n\n' +
      'event: delta\ndata: {"type":"delta","text":"សួស្តី"}\n\n' +
      'event: done\ndata: {"type":"done","answer":{"message_id":"msg_1","answer_md":"សួស្តី","sources":[],"answered_at":"2025-01-15T10:00:00Z"}}\n\n'

    const fetchImpl = vi.fn(
      async () =>
        new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    ) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    const events: string[] = []
    const answer = await api.tutor.streamAnswer({ question: 'សួរចម្លើយ' }, (event) => {
      events.push(event.type)
    })

    expect(events).toEqual(['start', 'delta', 'done'])
    expect(answer.answer_md).toBe('សួស្តី')
    expect(answer.message_id).toBe('msg_1')
  })

  it('throws ApiError on an error frame', async () => {
    const body =
      'event: error\ndata: {"type":"error","code":"quota_exceeded","message":"Daily limit reached"}\n\n'

    const fetchImpl = vi.fn(
      async () => new Response(body, { status: 200 }),
    ) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.tutor.streamAnswer({ question: 'hi' }, () => {})).rejects.toMatchObject({
      code: 'quota_exceeded',
      status: 200,
    })
  })

  it('throws when the stream ends without a done frame', async () => {
    const body = 'event: delta\ndata: {"type":"delta","text":"partial"}\n\n'
    const fetchImpl = vi.fn(
      async () => new Response(body, { status: 200 }),
    ) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.tutor.streamAnswer({ question: 'hi' }, () => {})).rejects.toMatchObject({
      code: 'stream_incomplete',
    })
  })

  it('maps a non-2xx stream response to ApiError', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { code: 'unauthorized', message: 'Sign in required' } }, 401),
    ) as unknown as typeof fetch
    const api = createApiClient({ baseUrl: BASE, fetchImpl })

    await expect(api.tutor.streamAnswer({ question: 'hi' }, () => {})).rejects.toMatchObject({
      code: 'unauthorized',
      status: 401,
    })
  })
})
