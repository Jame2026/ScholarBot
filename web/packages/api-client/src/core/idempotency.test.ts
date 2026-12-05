import { describe, expect, it } from 'vitest'

import { createIdempotencyKey, IDEMPOTENCY_HEADER, withIdempotencyKey } from './idempotency'

describe('createIdempotencyKey', () => {
  it('prefixes the key so the operation is recognizable in logs', () => {
    expect(createIdempotencyKey('order-pln_premium-USD')).toMatch(/^order-pln_premium-USD-.+/)
  })

  it('defaults the prefix to idem', () => {
    expect(createIdempotencyKey()).toMatch(/^idem-.+/)
  })

  it('never repeats a key', () => {
    const keys = new Set(Array.from({ length: 50 }, () => createIdempotencyKey()))
    expect(keys.size).toBe(50)
  })
})

describe('withIdempotencyKey', () => {
  it('attaches the header without mutating the input', () => {
    const headers: Record<string, string> = { Accept: 'application/json' }

    const result = withIdempotencyKey(headers)

    expect(result['Accept']).toBe('application/json')
    expect(result[IDEMPOTENCY_HEADER]).toBeTruthy()
    expect(headers[IDEMPOTENCY_HEADER]).toBeUndefined()
  })

  it('keeps a caller-supplied key so a retried action reuses it', () => {
    const result = withIdempotencyKey({}, 'order-pln_1-USD-fixed')
    expect(result[IDEMPOTENCY_HEADER]).toBe('order-pln_1-USD-fixed')
  })
})
