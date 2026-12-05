import { describe, expect, it } from 'vitest'

import { telegramAuthSchema } from './telegram-auth-schema'

/**
 * The auth payload is the untrusted boundary between Telegram and our backend:
 * `init_data` is only shape-checked here (the backend verifies the signature), so
 * the schema must reject empty, oversized and wrongly-typed bodies.
 */
describe('telegramAuthSchema', () => {
  it('accepts a realistic initData string', () => {
    const initData =
      'query_id=AAHdF6IQAAAAAN0XohDhrOrc&user=%7B%22id%22%3A279058397%7D&auth_date=1662771648&hash=c501b72ae2af52a594f9c03f4ea8dd4b'

    expect(telegramAuthSchema.safeParse({ init_data: initData }).success).toBe(true)
  })

  it('rejects an empty or missing init_data', () => {
    expect(telegramAuthSchema.safeParse({ init_data: '' }).success).toBe(false)
    expect(telegramAuthSchema.safeParse({}).success).toBe(false)
  })

  it('rejects an oversized payload before it reaches the backend', () => {
    const oversized = 'a'.repeat(8193)
    expect(telegramAuthSchema.safeParse({ init_data: oversized }).success).toBe(false)
  })

  it('rejects a non-string init_data', () => {
    expect(telegramAuthSchema.safeParse({ init_data: 42 }).success).toBe(false)
  })

  it('keeps an optional start_param and rejects an oversized one', () => {
    const base = { init_data: 'hash=abc&auth_date=1' }

    expect(telegramAuthSchema.safeParse({ ...base, start_param: 'lesson_abc' }).success).toBe(true)
    expect(telegramAuthSchema.safeParse({ ...base, start_param: 'x'.repeat(129) }).success).toBe(
      false,
    )
  })
})
