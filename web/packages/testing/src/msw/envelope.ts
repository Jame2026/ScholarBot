/**
 * Envelope helpers for MSW handlers.
 *
 * The backend answers with `{ data, meta? }` and errors with
 * `{ error: { code, message, details? } }` (CONVENTIONS.md §5). Building both
 * through these helpers keeps the mock surface byte-compatible with the real
 * contract, which is what makes the client's envelope unwrapping testable.
 */

import { HttpResponse, type JsonBodyType } from 'msw'

import type { ApiEnvelope, ApiMeta, Paginated } from '@scholarbot/api-client'

/** Wrap a payload in the success envelope. */
export function envelope<T>(data: T, meta?: ApiMeta): ApiEnvelope<T> {
  return meta === undefined ? { data } : { data, meta }
}

/** Build a paginated envelope from a fixture list. */
export function paginated<T>(data: T[], meta: ApiMeta): Paginated<T> {
  return { data, meta }
}

/**
 * Build the standard error body.
 *
 * Mirrors `{ error: { code, message, details } }` so client error mapping is
 * exercised faithfully.
 */
export function problemResponse(status: number, code: string, message: string, details?: unknown) {
  return HttpResponse.json(
    { error: { code, message, ...(details === undefined ? {} : { details }) } },
    { status },
  )
}

/** Placeholder for a `204 No Content` success. */
export function noContent(): Response {
  return new HttpResponse(null, { status: 204 })
}

/** Cast plain fixtures to MSW's JSON body type (interfaces have no index signature). */
export function jsonResponse(payload: unknown): Response {
  return HttpResponse.json(payload as JsonBodyType)
}
