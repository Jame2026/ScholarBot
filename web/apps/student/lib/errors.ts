import { isApiError } from '@scholarbot/api-client'

/**
 * Backend error code → i18n key mapping.
 *
 * Backend error text is never shown to students (FRONTEND_ARCHITECTURE.md §10):
 * we map the stable `error.code` to a catalog key and render that instead. The
 * mapping lives here, in one place, so a new backend code is a one-line change.
 */

/** Transport/unknown failure, used when nothing better is known. */
export const GENERIC_ERROR_KEY = 'errors.codes.unknown'

/** Copy for a timed-out tutor request. */
export const TIMEOUT_ERROR_KEY = 'tutor.errors.timeout'

const ERROR_CODE_KEYS: Readonly<Record<string, string>> = {
  // Transport-shaped failures produced by the shared client.
  network_error: 'errors.codes.networkError',
  timeout: TIMEOUT_ERROR_KEY,

  // Backend application codes (apperrors).
  unauthorized: 'errors.codes.unauthorized',
  token_expired: 'errors.codes.unauthorized',
  forbidden: 'errors.codes.forbidden',
  not_found: 'errors.codes.notFound',
  validation_failed: 'errors.codes.validationError',
  invalid_request: 'errors.codes.validationError',
  conflict: 'errors.codes.serverError',
  quota_exceeded: 'errors.codes.quotaExceeded',
  rate_limited: 'errors.codes.rateLimited',
  upstream_error: 'errors.codes.serverError',
  internal_error: 'errors.codes.serverError',
  payment_failed: 'errors.codes.paymentFailed',
  order_expired: 'errors.codes.orderExpired',
  order_not_found: 'errors.codes.notFound',
  subscription_required: 'errors.generic',
  subscription_inactive: 'errors.generic',
}

/** Maps a stable backend error code (e.g. from an SSE event) to a message key. */
export function errorKeyFromCode(code: string): string {
  return ERROR_CODE_KEYS[code] ?? GENERIC_ERROR_KEY
}

/** Maps an arbitrary thrown value to a localized message key. */
export function errorMessageKey(error: unknown): string {
  if (isApiError(error)) {
    return errorKeyFromCode(error.code)
  }

  if (error instanceof Error && error.name === 'AbortError') {
    // Aborted requests are always a timeout from the student's point of view.
    return TIMEOUT_ERROR_KEY
  }

  return GENERIC_ERROR_KEY
}

/** Detail message (never rendered raw) for logs/debugging only. */
export function errorDebugMessage(error: unknown): string {
  if (isApiError(error)) {
    return `${error.code}: ${error.message}`
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'unknown error'
}

/** HTTP status the app should surface for an API failure, if known. */
export function errorStatus(error: unknown): number | null {
  return isApiError(error) ? error.status : null
}

/**
 * Next.js error digest, when present.
 *
 * Server Components forward a generic message plus an opaque digest; it is the
 * only safe piece to show (as a support reference) and it matches the server log.
 */
export function errorDigest(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('digest' in error)) {
    return null
  }

  const digest = (error as { digest?: unknown }).digest
  return typeof digest === 'string' && digest.length > 0 ? digest : null
}

/** True when the failure is the daily tutor quota. */
export function isQuotaExceeded(error: unknown): boolean {
  return isApiError(error) && error.code === 'quota_exceeded'
}

/** True when the session is no longer valid and a re-login is required. */
export function isUnauthenticated(error: unknown): boolean {
  if (!isApiError(error)) {
    return false
  }

  return error.status === 401 || error.code === 'unauthorized' || error.code === 'token_expired'
}

/**
 * Localized key for an order status that is not `paid`.
 *
 * Checkout success comes only from the backend `GET /orders/{id}` payload, so
 * this mapping is the single source of truth for the non-success branches.
 */
export function orderStatusMessageKey(status: string): string {
  switch (status) {
    case 'paid':
      return 'checkout.status.paid'
    case 'failed':
      return 'checkout.status.failed'
    case 'expired':
      return 'checkout.status.expired'
    case 'refunded':
      return 'checkout.status.refunded'
    case 'pending':
      return 'checkout.status.pending'
    default:
      return 'checkout.status.unknown'
  }
}
