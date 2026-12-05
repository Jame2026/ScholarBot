/**
 * Correlation IDs for support and observability.
 *
 * The backend echoes a request identifier in `x-request-id` on every response,
 * including failures. Reading it off the response and attaching it to
 * {@link ApiError} lets an error screen show a reference code that support can
 * trace (FRONTEND_ARCHITECTURE.md §10) without logging the payload.
 */

/** Response header carrying the backend's correlation ID. */
export const REQUEST_ID_HEADER = 'x-request-id'

/** Request header used when the caller wants to supply its own trace ID. */
export const REQUEST_ID_REQUEST_HEADER = 'X-Request-ID'

/** Read the correlation ID from a response, or `null` when absent. */
export function readRequestId(response: Response): string | null {
  const value = response.headers.get(REQUEST_ID_HEADER)
  return value !== null && value.length > 0 ? value : null
}

/**
 * Minimal shape the attach helper needs.
 *
 * Structural rather than `ApiError` so this module stays a leaf and cannot
 * create an import cycle with `./errors`.
 */
interface RequestIdCarrier {
  requestId?: string | null
}

/**
 * Attach a request ID to an error instance, returning `true` when it stuck.
 *
 * Errors crossing a transport boundary are plain objects as often as class
 * instances, so the assignment is best-effort and never throws.
 */
export function attachRequestId(error: unknown, requestId: string | null): boolean {
  if (requestId === null) return false
  if (typeof error !== 'object' || error === null) return false

  try {
    ;(error as RequestIdCarrier).requestId = requestId
    return true
  } catch {
    // Frozen/sealed error objects are fine to skip; the ID is diagnostic only.
    return false
  }
}
