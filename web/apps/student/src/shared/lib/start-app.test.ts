import { describe, expect, it } from 'vitest'

import { parseStartAppParam, resolveStartAppRoute } from './start-app'

/**
 * Deep links are the bridge between bot buttons and Mini App screens, so the
 * grammar is tested from raw payload to final href.
 */
describe('parseStartAppParam', () => {
  it('parses lesson, plan and checkout targets', () => {
    expect(parseStartAppParam('lesson_abc123')).toEqual({ kind: 'lesson', id: 'abc123' })
    expect(parseStartAppParam('plan_plan_1')).toEqual({ kind: 'plan', id: 'plan_1' })
    expect(parseStartAppParam('checkout_order_9')).toEqual({ kind: 'checkout', id: 'order_9' })
  })

  it('rejects empty, unknown and id-less payloads', () => {
    expect(parseStartAppParam(null)).toBeNull()
    expect(parseStartAppParam('')).toBeNull()
    expect(parseStartAppParam('lesson_')).toBeNull()
    expect(parseStartAppParam('something-else')).toBeNull()
  })
})

describe('resolveStartAppRoute', () => {
  it('routes a lesson deep link through the lessons browser', () => {
    // A bare lesson id has no subject/chapter, so the browser canonicalizes the URL.
    expect(resolveStartAppRoute('lesson_abc123', 'km')).toEqual({
      target: { kind: 'lesson', id: 'abc123' },
      href: '/km/lessons?lesson=abc123',
    })
  })

  it('routes checkout deep links to the checkout screen', () => {
    expect(resolveStartAppRoute('checkout_order_9', 'en').href).toBe('/en/checkout/order_9')
  })

  it('falls back to the Mini App home for unusable payloads', () => {
    expect(resolveStartAppRoute(null, 'km')).toEqual({ target: null, href: '/km' })
    expect(resolveStartAppRoute('garbage', 'en')).toEqual({ target: null, href: '/en' })
  })
})
