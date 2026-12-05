/**
 * API error type and response → error mapping.
 *
 * The backend returns `{ error: { code, message, details } }` with a status code
 * (CONVENTIONS.md §5). Apps map `code` to a localized message from the `errors`
 * catalog — never render `message` straight to a student.
 */

import { readRequestId } from './request-id'
import type { ApiErrorBody } from './wire'

/** Error thrown for any non-2xx API response or failed transport. */
export class ApiError extends Error {
  /** HTTP status code; `0` when the request never reached the server. */
  readonly status: number

  /** Stable machine-readable code, e.g. `validation_error`, `quota_exceeded`. */
  readonly code: string

  /** Optional validation details (usually a field -> message map). */
  readonly details?: unknown

  /**
   * Backend correlation ID (`x-request-id`), when the response carried one.
   *
   * Show this in error states so support can find the request; it is diagnostic
   * only and never part of a business rule.
   */
  readonly requestId: string | null

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
    requestId: string | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.requestId = requestId
  }

  /** True for 5xx responses and transport failures (status `0`). */
  get isServerError(): boolean {
    return this.status === 0 || this.status >= 500
  }

  /** True for 401/403 responses. */
  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403
  }
}

/** Type guard for unknown thrown values. */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** True when the body looks like the standard error envelope. */
export function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as ApiErrorBody).error === 'object' &&
    (value as ApiErrorBody).error !== null &&
    typeof (value as ApiErrorBody).error.code === 'string'
  )
}

/**
 * Build a transport-aware {@link ApiError} from a failed response.
 *
 * Falls back to `http_<status>` when the body is not the JSON error envelope
 * (proxy error pages, empty 502s) so callers always get a usable code, and
 * attaches the response's correlation ID when present.
 */
export async function toApiError(response: Response): Promise<ApiError> {
  const requestId = readRequestId(response)

  let parsed: unknown = null
  try {
    parsed = await response.json()
  } catch {
    // A non-JSON body (proxy error page, empty 502) still needs a usable error.
  }

  if (isErrorBody(parsed)) {
    return new ApiError(
      response.status,
      parsed.error.code,
      parsed.error.message,
      parsed.error.details,
      requestId,
    )
  }

  return new ApiError(
    response.status,
    response.status === 0 ? 'network_error' : `http_${response.status}`,
    response.statusText.length > 0 ? response.statusText : 'Request failed',
    undefined,
    requestId,
  )
}
