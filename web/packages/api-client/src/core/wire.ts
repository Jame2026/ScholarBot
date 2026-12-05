/**
 * Wire primitives shared by every endpoint module.
 *
 * These mirror the backend JSON exactly: **snake_case** field names, ISO-8601
 * UTC timestamps, and `BigInt` columns sent as `string | number`
 * (CONVENTIONS.md §5). Feature-specific payloads live next to the endpoints
 * that use them (`../endpoints/*`); only the cross-cutting envelope and scalar
 * aliases live here.
 */

/** Externally visible IDs are `public_id` strings (never database integers). */
export type Id = string

/** ISO-8601 timestamp, e.g. `2025-01-15T10:30:00Z`. */
export type IsoDateTime = string

/**
 * A BIGINT column serialized as JSON.
 *
 * Go's `encoding/json` emits large integers as numbers, but anything beyond
 * `Number.MAX_SAFE_INTEGER` loses precision, so the backend may send a string.
 * Money helpers accept both.
 */
export type IntegerString = string | number

/** Success envelope: `{ data, meta }`. Lists carry pagination in `meta`. */
export interface ApiEnvelope<T> {
  data: T
  meta?: ApiMeta
}

/** Pagination metadata returned with list responses. */
export interface ApiMeta {
  page: number
  per_page: number
  total: number
  total_pages: number
}

/** An unwrapped list response. */
export interface Paginated<T> {
  data: T[]
  meta: ApiMeta
}

/** Error body: `{ error: { code, message, details } }`. */
export interface ApiErrorBody {
  error: {
    code: string
    message: string
    details?: unknown
  }
}
