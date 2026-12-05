/**
 * Header forwarding for server-side API calls.
 *
 * A Server Component that calls the API on behalf of the current request must
 * forward the *incoming* request's headers: the session cookie is httpOnly and
 * never readable from JavaScript, so it can only be relayed (FRONTEND_ARCHITECTURE.md §6).
 *
 * Only an allow-list is forwarded. Copying every header would leak `Host`,
 * `Authorization`, and proxy headers between two different services.
 */

/** Incoming headers as `next/headers` `headers()` or a plain object. */
export type HeaderSource = Headers | Readonly<Record<string, string | string[] | undefined>>

/**
 * Headers forwarded from the incoming request to the API.
 *
 * - `cookie` carries the httpOnly session (and CSRF cookie on cookie-auth flows).
 * - `accept-language` lets the API localize errors and content.
 * - `user-agent` is used for Telegram client analytics server-side.
 * - `x-request-id` keeps one correlation ID across the BFF hop.
 */
export const FORWARDED_REQUEST_HEADERS = [
  'cookie',
  'accept-language',
  'user-agent',
  'x-request-id',
] as const

/** Read one header from either a `Headers` instance or a plain object. */
function readHeader(source: HeaderSource, name: string): string | null {
  if (source instanceof Headers) return source.get(name)

  for (const [key, value] of Object.entries(source)) {
    if (key.toLowerCase() !== name) continue
    if (Array.isArray(value)) return value.join(', ')
    return value ?? null
  }

  return null
}

/**
 * Build the header set a server-side client should forward.
 *
 * Absent headers are omitted rather than sent empty, so the API sees the same
 * request it would have received directly.
 */
export function getRequestHeaders(source: HeaderSource = {}): Record<string, string> {
  const forwarded: Record<string, string> = {}

  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = readHeader(source, name)
    if (value !== null && value.length > 0) forwarded[name] = value
  }

  return forwarded
}
