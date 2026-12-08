import { CSRF_COOKIE_NAME } from '@admin/server/session-cookie';

/**
 * Client-side CSRF double-submit token reader.
 *
 * The token cookie is intentionally readable by JavaScript (`httpOnly: false`)
 * — that is what makes double submit work — but it is useless alone: the
 * attacker's origin cannot read it, so a cross-site request cannot produce a
 * matching pair. Server Actions forward it as `csrfToken` and `assertMutationAllowed`
 * compares it to the cookie on the request.
 *
 * No token is ever stored in `localStorage`.
 */
export function readCsrfToken(): string | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const prefix = `${CSRF_COOKIE_NAME}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return undefined;
}

/** Thrown client-side when the page is missing its CSRF cookie (stale reload). */
export class MissingCsrfTokenError extends Error {
  readonly code = 'csrf_invalid' as const;

  constructor() {
    super('CSRF cookie is missing; reload the page');
    this.name = 'MissingCsrfTokenError';
  }
}

export function requireCsrfToken(): string {
  const token = readCsrfToken();
  if (!token) {
    throw new MissingCsrfTokenError();
  }
  return token;
}
