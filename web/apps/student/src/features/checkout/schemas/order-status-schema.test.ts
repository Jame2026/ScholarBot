import { describe, expect, it } from 'vitest'

import { orderIdSchema } from './order-status-schema'

describe('orderIdSchema', () => {
  it('accepts a prefixed ULID public id', () => {
    expect(orderIdSchema.safeParse('ord_01JD8Z3K9M2Q7R5T6V8W0X1Y2Z').success).toBe(true)
  })

  it.each([
    ['an empty string', ''],
    ['a path traversal', '../admin'],
    ['a query string', 'ord_1?x=1'],
    ['an over-long id', 'o'.repeat(65)],
    ['Khmer text', 'បញ្ជាទិញ'],
  ])('rejects %s', (_label, value) => {
    expect(orderIdSchema.safeParse(value).success).toBe(false)
  })

  it('rejects a non-string', () => {
    expect(orderIdSchema.safeParse(42).success).toBe(false)
  })
})
