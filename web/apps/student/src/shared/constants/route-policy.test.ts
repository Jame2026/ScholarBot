import { describe, expect, it } from 'vitest'

import {
  AUTHENTICATED_SEGMENTS,
  isAuthenticatedPath,
  resolveSessionCookieName,
  splitLocalePath,
} from './route-policy'

/**
 * The proxy's routing policy is security-adjacent: it decides which paths get a
 * UX redirect. The backend still enforces access, but a wrong list would either
 * expose a broken screen or bounce anonymous visitors needlessly.
 */
function isLocale(value: string): boolean {
  return value === 'km' || value === 'en'
}

describe('splitLocalePath', () => {
  it('separates a supported locale prefix from the path', () => {
    expect(splitLocalePath('/km/lessons/abc', isLocale)).toEqual({
      locale: 'km',
      pathWithoutLocale: '/lessons/abc',
    })
  })

  it('treats a non-locale first segment as an unprefixed path', () => {
    expect(splitLocalePath('/about', isLocale)).toEqual({
      locale: null,
      pathWithoutLocale: '/about',
    })
    expect(splitLocalePath('/fr/lessons', isLocale)).toEqual({
      locale: null,
      pathWithoutLocale: '/fr/lessons',
    })
  })

  it('handles the bare locale root and the empty path', () => {
    expect(splitLocalePath('/en', isLocale)).toEqual({ locale: 'en', pathWithoutLocale: '/' })
    expect(splitLocalePath('/', isLocale)).toEqual({ locale: null, pathWithoutLocale: '/' })
  })
})

describe('isAuthenticatedPath', () => {
  it('covers every student app segment', () => {
    for (const segment of AUTHENTICATED_SEGMENTS) {
      expect(isAuthenticatedPath(`/${segment}`)).toBe(true)
      expect(isAuthenticatedPath(`/${segment}/nested/id`)).toBe(true)
    }
  })

  it('leaves the public site, legal, payment result, login and Mini App entry public', () => {
    expect(isAuthenticatedPath('/')).toBe(false)
    expect(isAuthenticatedPath('/pricing')).toBe(false)
    expect(isAuthenticatedPath('/legal/terms')).toBe(false)
    expect(isAuthenticatedPath('/payment/result')).toBe(false)
    expect(isAuthenticatedPath('/login')).toBe(false)
    expect(isAuthenticatedPath('/tg')).toBe(false)
    expect(isAuthenticatedPath('/tg/start')).toBe(false)
  })

  it('does not match a segment by prefix', () => {
    expect(isAuthenticatedPath('/lessons-archive')).toBe(false)
    expect(isAuthenticatedPath('/tutorz')).toBe(false)
  })
})

describe('resolveSessionCookieName', () => {
  it('falls back to the documented cookie name', () => {
    const previous = process.env.SESSION_COOKIE_NAME
    delete process.env.SESSION_COOKIE_NAME

    expect(resolveSessionCookieName()).toBe('sb_session')

    process.env.SESSION_COOKIE_NAME = previous
  })

  it('honours a configured override', () => {
    const previous = process.env.SESSION_COOKIE_NAME
    process.env.SESSION_COOKIE_NAME = 'custom_session'

    expect(resolveSessionCookieName()).toBe('custom_session')

    if (previous === undefined) {
      delete process.env.SESSION_COOKIE_NAME
    } else {
      process.env.SESSION_COOKIE_NAME = previous
    }
  })
})
