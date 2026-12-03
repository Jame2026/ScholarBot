/**
 * API error type.
 *
 * The backend returns `{ error: { code, message, details } }` with a status code
 * (CONVENTIONS.md §5). Apps map `code` to a localized message from the `errors`
 * catalog — never render `message` straight to a student.
 */

/** Error thrown for any non-2xx API response or failed transport. */
export class ApiError extends Error {
  /** HTTP status code; `0` when the request never reached the server. */
  readonly status: number

  /** Stable machine-readable code, e.g. `validation_error`, `quota_exceeded`. */
  readonly code: string

  /** Optional validation details (usually a field -> message map). */
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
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
