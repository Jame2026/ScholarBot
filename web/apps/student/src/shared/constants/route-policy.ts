/**
 * Route-level policy shared by the proxy and the server session helpers.
 *
 * Lives in `shared/constants` because it is feature-agnostic configuration, and it
 * is deliberately free of `server-only`: the proxy runs outside the React server
 * environment and still needs these values.
 */

/** httpOnly cookie that holds the backend session token. */
export const SESSION_COOKIE_NAME = 'sb_session'

/**
 * Route groups under `/[locale]` that require a session.
 *
 * These are UX guards only: every data access is still authorized by the backend
 * with the student's own token.
 */
export const AUTHENTICATED_SEGMENTS: readonly string[] = [
  'lessons',
  'tutor',
  'subscription',
  'checkout',
  'profile',
]

/** Public routes that live outside the `[locale]` segment. */
export const PUBLIC_API_PREFIX = '/api'

export interface SplitPath {
  /** Locale prefix found in the path, if any. */
  readonly locale: string | null
  /** Path with the locale prefix removed (always starts with `/`). */
  readonly pathWithoutLocale: string
}

/** Splits `/km/lessons/abc` into `{ locale: 'km', pathWithoutLocale: '/lessons/abc' }`. */
export function splitLocalePath(
  pathname: string,
  isLocale: (value: string) => boolean,
): SplitPath {
  const segments = pathname.split('/').filter((segment) => segment.length > 0)
  const [first, ...rest] = segments

  if (!first || !isLocale(first)) {
    return { locale: null, pathWithoutLocale: pathname }
  }

  return { locale: first, pathWithoutLocale: `/${rest.join('/')}` }
}

/** True when the path (without locale) needs a session cookie. */
export function isAuthenticatedPath(pathWithoutLocale: string): boolean {
  const firstSegment = pathWithoutLocale.split('/').filter((segment) => segment.length > 0)[0]

  if (!firstSegment) {
    return false
  }

  return AUTHENTICATED_SEGMENTS.includes(firstSegment)
}

/** Reads the configured cookie name, falling back to the default. */
export function resolveSessionCookieName(): string {
  const configured = process.env.SESSION_COOKIE_NAME
  return configured && configured.length > 0 ? configured : SESSION_COOKIE_NAME
}
