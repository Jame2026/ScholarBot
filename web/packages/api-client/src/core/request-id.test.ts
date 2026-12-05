import { describe, expect, it } from 'vitest'

import { isErrorBody } from './errors'
import { attachRequestId, readRequestId, REQUEST_ID_HEADER } from './request-id'

/** Build a response carrying a correlation ID. */
function responseWithRequestId(requestId: string): Response {
  return new Response('{}', { status: 500, headers: { [REQUEST_ID_HEADER]: requestId } })
}

describe('readRequestId', () => {
  it('reads the correlation ID from the response headers', () => {
    expect(readRequestId(responseWithRequestId('req_abc'))).toBe('req_abc')
  })

  it('returns null when the header is absent', () => {
    expect(readRequestId(new Response('{}'))).toBeNull()
  })

  it('returns null for an empty header value', () => {
    expect(readRequestId(responseWithRequestId(''))).toBeNull()
  })
})

describe('attachRequestId', () => {
  it('attaches the ID to an error object', () => {
    const error: { message: string; requestId?: string | null } = { message: 'boom' }

    expect(attachRequestId(error, 'req_xyz')).toBe(true)
    expect(error.requestId).toBe('req_xyz')
  })

  it('skips non-objects and missing IDs', () => {
    expect(attachRequestId('boom', 'req_xyz')).toBe(false)
    expect(attachRequestId({}, null)).toBe(false)
  })
})

describe('isErrorBody', () => {
  it('accepts the backend error envelope', () => {
    expect(isErrorBody({ error: { code: 'not_found', message: 'Missing' } })).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isErrorBody(null)).toBe(false)
    expect(isErrorBody({ error: 'not_found' })).toBe(false)
    expect(isErrorBody({ error: { message: 'Missing' } })).toBe(false)
  })
})
