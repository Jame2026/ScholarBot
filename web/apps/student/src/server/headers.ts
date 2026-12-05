/**
 * Response-header policy shared by the proxy, the Route Handlers and `next.config.ts`.
 *
 * Kept dependency-free (no imports, no `server-only`) on purpose: the proxy runs
 * outside the React server environment, and `next.config.ts` is evaluated before any
 * app module exists, so both must be able to import this file.
 *
 * The real enforcement is the per-request CSP built in `csp.ts`; the headers below are
 * defence in depth and apply even to responses the proxy does not touch.
 */

/** Header carrying the full Content-Security-Policy. */
export const CSP_HEADER = 'Content-Security-Policy'

/** Header used to hand the per-request nonce from the proxy to the RSC render pass. */
export const CSP_NONCE_HEADER = 'x-scholarbot-nonce'

/** Static, non-per-request security headers (FRONTEND_ARCHITECTURE.md §13). */
export const SECURITY_HEADERS: ReadonlyArray<{ readonly key: string; readonly value: string }> = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

/** Applies {@link SECURITY_HEADERS} to a `Headers` instance. */
export function applySecurityHeaders(headers: Headers): void {
  for (const header of SECURITY_HEADERS) {
    headers.set(header.key, header.value)
  }
}
