import { ApiError } from '@scholarbot/api-client';
import { describe, expect, it } from 'vitest';

import {
  actionFailure,
  actionSuccess,
  isActionFailure,
  isNotFoundError,
  localizeErrorCode,
  messageKeyForCode,
  normalizeErrorCode,
  toAppError,
  ZodPayloadError,
} from '@admin/shared/lib/errors';

/**
 * Backend error codes must map to localized catalog keys (never raw backend
 * text). These tests pin the mapping so a new backend code cannot silently show an
 * English provider message to a Khmer-speaking staff member.
 */
describe('normalizeErrorCode', () => {
  it('lowercases, trims and snake-cases a code', () => {
    expect(normalizeErrorCode('  Validation-Error ')).toBe('validation_error');
    expect(normalizeErrorCode('RATE LIMIT')).toBe('rate_limit');
  });

  it('falls back to `unknown` for an absent code', () => {
    expect(normalizeErrorCode(undefined)).toBe('unknown');
    expect(normalizeErrorCode('')).toBe('unknown');
  });
});

describe('messageKeyForCode', () => {
  it('maps known backend codes', () => {
    expect(messageKeyForCode('validation_error')).toBe('errors.validation_error');
    expect(messageKeyForCode('forbidden')).toBe('errors.forbidden');
    expect(messageKeyForCode('not_found')).toBe('errors.not_found');
    expect(messageKeyForCode('quota_exceeded')).toBe('errors.quota_exceeded');
    expect(messageKeyForCode('rate_limited')).toBe('errors.rate_limited');
    expect(messageKeyForCode('upstream_error')).toBe('errors.upstream_error');
  });

  it('maps aliases the backend uses for the same condition', () => {
    expect(messageKeyForCode('unauthorized')).toBe('errors.unauthenticated');
    expect(messageKeyForCode('token_expired')).toBe('errors.unauthenticated');
    expect(messageKeyForCode('permission_denied')).toBe('errors.forbidden');
    expect(messageKeyForCode('too_many_requests')).toBe('errors.rate_limited');
    expect(messageKeyForCode('server_error')).toBe('errors.internal_error');
  });

  it('maps our local guard codes', () => {
    expect(messageKeyForCode('csrf_invalid')).toBe('errors.csrf_invalid');
    expect(messageKeyForCode('origin_invalid')).toBe('errors.origin_invalid');
    expect(messageKeyForCode('refund_amount_invalid')).toBe('errors.refund_amount_invalid');
  });

  it('falls back to a generic message for an unknown code', () => {
    expect(messageKeyForCode('some_new_backend_code')).toBe('errors.unknown');
  });
});

describe('localizeErrorCode', () => {
  it('returns Khmer by default and English on request', () => {
    const km = localizeErrorCode('km', 'forbidden');
    const en = localizeErrorCode('en', 'forbidden');
    expect(km).not.toBe(en);
    expect(km).toContain('សិទ្ធិ');
    expect(en).toBe('Your account is not allowed to do this.');
  });
});

describe('toAppError', () => {
  it('keeps the machine code and drops the raw backend message', () => {
    const error = new ApiError(422, 'validation_error', 'pgx: deadlock detected');
    const appError = toAppError(error, 'km');
    expect(appError.code).toBe('validation_error');
    expect(appError.status).toBe(422);
    // Never the provider/database text:
    expect(appError.message).not.toContain('pgx');
    expect(appError.message).toBe(localizeErrorCode('km', 'validation_error'));
  });

  it('maps a transport failure to the network message', () => {
    const appError = toAppError(new TypeError('fetch failed'), 'en');
    expect(appError.code).toBe('network');
    expect(appError.message).toBe('Could not reach the server.');
  });

  it('maps an unknown thrown value to a generic error', () => {
    expect(toAppError('boom', 'en').code).toBe('unknown');
  });

  it('maps a Zod payload failure to validation_error', () => {
    const appError = toAppError(new ZodPayloadError(['validation.required']), 'en');
    expect(appError.code).toBe('validation_error');
  });

  it('maps a plain Error to internal_error without leaking its message', () => {
    const appError = toAppError(new Error('secret internal detail'), 'en');
    expect(appError.code).toBe('internal_error');
    expect(appError.message).not.toContain('secret internal detail');
  });
});

describe('ActionResult helpers', () => {
  it('wraps success and failure', () => {
    const success = actionSuccess({ id: 'x' });
    expect(success.ok).toBe(true);
    expect(isActionFailure(success)).toBe(false);

    const failure = actionFailure(new ApiError(403, 'forbidden', 'nope'), 'en');
    expect(failure.ok).toBe(false);
    expect(isActionFailure(failure)).toBe(true);
    if (isActionFailure(failure)) {
      expect(failure.code).toBe('forbidden');
    }
  });
});

describe('isNotFoundError', () => {
  it('matches a 404 status or a not_found code only', () => {
    expect(isNotFoundError({ status: 404 })).toBe(true);
    expect(isNotFoundError({ code: 'not_found' })).toBe(true);
    expect(isNotFoundError({ status: 500, code: 'internal' })).toBe(false);
    expect(isNotFoundError(null)).toBe(false);
    expect(isNotFoundError('not_found')).toBe(false);
  });
});
