import { afterEach, describe, expect, it } from 'vitest'

import { resolveSessionCookieName } from './session-cookie-name'

describe('resolveSessionCookieName', () => {
  const previous = process.env.SESSION_COOKIE_NAME

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.SESSION_COOKIE_NAME
    } else {
      process.env.SESSION_COOKIE_NAME = previous
    }
  })

  it('falls back to the documented cookie name', () => {
    delete process.env.SESSION_COOKIE_NAME

    expect(resolveSessionCookieName()).toBe('sb_session')
  })

  it('falls back when the variable is set but empty', () => {
    process.env.SESSION_COOKIE_NAME = ''

    expect(resolveSessionCookieName()).toBe('sb_session')
  })

  it('honours a configured override', () => {
    process.env.SESSION_COOKIE_NAME = 'custom_session'

    expect(resolveSessionCookieName()).toBe('custom_session')
  })
})
