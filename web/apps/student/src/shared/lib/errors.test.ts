import { describe, expect, it } from 'vitest'

import { ApiError } from '@scholarbot/api-client'

import {
  GENERIC_ERROR_KEY,
  errorKeyFromCode,
  errorMessageKey,
  errorStatus,
  isQuotaExceeded,
  isUnauthenticated,
  orderStatusMessageKey,
} from './errors'

/**
 * Builds an `ApiError` without depending on its constructor argument order:
 * what matters for mapping is the prototype (for `isApiError`) plus `code` and
 * `status`. The shared client's constructor signature is its own concern.
 */
function apiError(code: string, status: number): ApiError {
  const error = Object.create(ApiError.prototype) as ApiError
  return Object.assign(error, { code, status, message: code })
}

describe('errorMessageKey', () => {
  it('maps known backend codes to catalog keys', () => {
    expect(errorMessageKey(apiError('quota_exceeded', 429))).toBe('errors.codes.quotaExceeded')
    expect(errorMessageKey(apiError('validation_failed', 422))).toBe(
      'errors.codes.validationError',
    )
  })

  it('falls back to the generic key for unknown codes and foreign errors', () => {
    expect(errorMessageKey(apiError('brand_new_code', 400))).toBe(GENERIC_ERROR_KEY)
    expect(errorMessageKey(new Error('boom'))).toBe(GENERIC_ERROR_KEY)
    expect(errorMessageKey('string thrown')).toBe(GENERIC_ERROR_KEY)
  })

  it('treats an aborted request as a timeout', () => {
    const abort = new Error('aborted')
    abort.name = 'AbortError'
    expect(errorMessageKey(abort)).toBe('tutor.errors.timeout')
  })
})

describe('error introspection', () => {
  it('detects quota and auth failures', () => {
    expect(isQuotaExceeded(apiError('quota_exceeded', 429))).toBe(true)
    expect(isQuotaExceeded(new Error('x'))).toBe(false)
    expect(isUnauthenticated(apiError('unauthorized', 401))).toBe(true)
    expect(isUnauthenticated(apiError('token_expired', 401))).toBe(true)
    expect(isUnauthenticated(new Error('x'))).toBe(false)
  })

  it('exposes the HTTP status only for API errors', () => {
    expect(errorStatus(apiError('not_found', 404))).toBe(404)
    expect(errorStatus(new Error('x'))).toBeNull()
  })

  it('maps codes through the shared table', () => {
    expect(errorKeyFromCode('order_expired')).toBe('errors.codes.orderExpired')
    expect(errorKeyFromCode('nope')).toBe(GENERIC_ERROR_KEY)
  })
})

describe('orderStatusMessageKey', () => {
  it('maps every terminal order state to copy', () => {
    expect(orderStatusMessageKey('paid')).toBe('checkout.status.paid')
    expect(orderStatusMessageKey('failed')).toBe('checkout.status.failed')
    expect(orderStatusMessageKey('expired')).toBe('checkout.status.expired')
    expect(orderStatusMessageKey('refunded')).toBe('checkout.status.refunded')
    expect(orderStatusMessageKey('pending')).toBe('checkout.status.pending')
    expect(orderStatusMessageKey('something_else')).toBe('checkout.status.unknown')
  })
})
