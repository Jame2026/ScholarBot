import { isApiError } from '@scholarbot/api-client';
import { z } from 'zod';

import type { AdminMessageKey, AdminLocale } from '@admin/i18n/messages';
import { translate } from '@admin/i18n/messages';

/**
 * Error normalisation shared by Server Actions, Route Handlers, Server
 * Components and client components.
 *
 * Rule from FRONTEND_ARCHITECTURE §10: backend error `code` values map to
 * localized messages — raw backend text is never rendered. This module is
 * intentionally isomorphic (no `server-only`) so the same mapping backs the
 * `error.tsx` boundaries and the client dialogs.
 */

/** Backend error codes this dashboard knows how to explain. snake_case, as the API sends them. */
const ERROR_CODE_MESSAGE_KEYS: Record<string, AdminMessageKey> = {
  validation_error: 'errors.validation_error',
  validation_failed: 'errors.validation_error',
  unprocessable_entity: 'errors.validation_error',
  unauthenticated: 'errors.unauthenticated',
  unauthorized: 'errors.unauthenticated',
  token_expired: 'errors.unauthenticated',
  forbidden: 'errors.forbidden',
  permission_denied: 'errors.forbidden',
  not_found: 'errors.not_found',
  conflict: 'errors.conflict',
  already_refunded: 'errors.conflict',
  quota_exceeded: 'errors.quota_exceeded',
  rate_limited: 'errors.rate_limited',
  too_many_requests: 'errors.rate_limited',
  upstream_error: 'errors.upstream_error',
  upstream_unavailable: 'errors.upstream_error',
  internal_error: 'errors.internal_error',
  server_error: 'errors.internal_error',
  network: 'errors.network',
  csrf_invalid: 'errors.csrf_invalid',
  invalid_csrf_token: 'errors.csrf_invalid',
  origin_invalid: 'errors.origin_invalid',
  refund_amount_invalid: 'errors.refund_amount_invalid',
};

/** Our own client-side codes, thrown by the proxy guard and the CSRF guard. */
export type LocalErrorCode = 'csrf_invalid' | 'origin_invalid' | 'unauthenticated' | 'forbidden';

export interface AppError {
  /** Machine-readable code (`snake_case`), safe to branch on. */
  code: string;
  /** Localized, user-safe message. */
  message: string;
  /** HTTP status when the error came from the API, otherwise `undefined`. */
  status?: number;
}

export function normalizeErrorCode(code: string | undefined | null): string {
  if (!code) {
    return 'unknown';
  }
  return code.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function messageKeyForCode(code: string | undefined | null): AdminMessageKey {
  const key = ERROR_CODE_MESSAGE_KEYS[normalizeErrorCode(code)];
  return key ?? 'errors.unknown';
}

export function localizeErrorCode(locale: AdminLocale, code: string | undefined | null): string {
  return translate(locale, messageKeyForCode(code));
}

/**
 * Converts anything thrown by the API layer into a display-safe error.
 * Backend `message`/`details` are deliberately dropped: they may contain
 * provider payloads or identifiers staff should not see.
 */
export function toAppError(error: unknown, locale: AdminLocale): AppError {
  if (isApiError(error)) {
    return {
      code: normalizeErrorCode(error.code),
      message: localizeErrorCode(locale, error.code),
      status: error.status,
    };
  }
  if (error instanceof ZodPayloadError) {
    return { code: 'validation_error', message: localizeErrorCode(locale, 'validation_error') };
  }
  if (error instanceof Error) {
    // Transport failures from `fetch` arrive as TypeError("fetch failed").
    if (error.name === 'TypeError' || error.name === 'AbortError') {
      return { code: 'network', message: localizeErrorCode(locale, 'network') };
    }
    return { code: 'internal_error', message: localizeErrorCode(locale, 'internal_error') };
  }
  return { code: 'unknown', message: localizeErrorCode(locale, 'unknown') };
}

/** Thrown when a payload fails Zod validation; mapped to `validation_error`. */
export class ZodPayloadError extends Error {
  readonly code = 'validation_error' as const;

  constructor(readonly issues: readonly string[]) {
    super(`Invalid payload: ${issues.join('; ')}`);
    this.name = 'ZodPayloadError';
  }
}

/**
 * Flattens a Zod error into catalog keys so the same message is shown for
 * client-side field errors and server-side action failures.
 */
export function zodIssuesToMessageKeys(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const message = issue.message;
    // Schema messages are catalog keys (`validation.required`); anything else is
    // an already-human message and is passed through unchanged.
    return typeof message === 'string' && message.length > 0 ? message : 'validation.required';
  });
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

export function actionSuccess<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function actionFailure(error: unknown, locale: AdminLocale): ActionResult<never> {
  const appError = toAppError(error, locale);
  return { ok: false, code: appError.code, message: appError.message };
}

export function isActionFailure<T>(
  result: ActionResult<T>,
): result is { ok: false; code: string; message: string } {
  return !result.ok;
}

/** True for an API 404, so a detail route can call `notFound()` instead of erroring. */
export function isNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { status?: unknown; code?: unknown };
  return candidate.status === 404 || candidate.code === 'not_found';
}
