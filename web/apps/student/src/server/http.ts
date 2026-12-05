import 'server-only'

import { NextResponse } from 'next/server'

import { errorKeyFromCode } from '@/shared/lib/errors'

import { applySecurityHeaders } from './headers'

/**
 * JSON helpers for the BFF Route Handlers.
 *
 * Route Handlers are the only place where a backend failure is allowed to reach the
 * browser — and even there only the stable error `code` crosses the boundary: the
 * message is replaced by the shared i18n key so no backend text is ever rendered
 * (FRONTEND_ARCHITECTURE.md §10).
 */

interface FailureOptions {
  /** HTTP status the handler wants to report; clamped to a valid response status. */
  readonly status?: number
}

/** Reads `code`/`status` off an unknown thrown value without trusting it. */
function describeError(error: unknown): { code: string; status: number } {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : 'internal_error'
  const status =
    error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
      ? error.status
      : 502

  return { code, status: status >= 400 && status < 600 ? status : 502 }
}

/** A `no-store` success envelope (`{ data }`), matching the backend's shape. */
export function okResponse(data: unknown, status = 200): NextResponse {
  const response = NextResponse.json(
    { data },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
  applySecurityHeaders(response.headers)

  return response
}

/** A `no-store` failure envelope carrying a stable code and its i18n key. */
export function errorResponse(code: string, status: number, messageKey?: string): NextResponse {
  const response = NextResponse.json(
    { error: { code, message: messageKey ?? errorKeyFromCode(code) } },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
  applySecurityHeaders(response.headers)

  return response
}

/**
 * Converts a thrown backend/auth failure into a safe JSON response.
 *
 * Used by the auth and tutor handlers so both report identical shapes and neither can
 * accidentally forward a backend message.
 */
export function errorResponseFrom(error: unknown, options: FailureOptions = {}): NextResponse {
  const described = describeError(error)
  const status = options.status ?? described.status

  return errorResponse(described.code, status)
}
