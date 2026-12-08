import 'server-only';

import { headers } from 'next/headers';

import { getEnv } from '@admin/env';
import { readCsrfCookie } from '@admin/server/session';
import { csrfTokensMatch, isAllowedOrigin } from '@admin/server/session-cookie';

/**
 * CSRF defence for every mutation (Server Action and Route Handler).
 *
 * Two independent checks, per FRONTEND_ARCHITECTURE §6:
 *  1. strict Origin/Host check — a cross-site form post is rejected outright;
 *  2. double-submit token — the value rendered into the page (readable cookie,
 *     `sb_admin_csrf`) must equal the value submitted in the action payload.
 *
 * Tokens are HMAC-free random values: secrecy is not required for double
 * submit, only that an attacker on another origin cannot read the cookie.
 */

export type MutationErrorCode = 'csrf_invalid' | 'origin_invalid';

export class MutationRejectedError extends Error {
  constructor(readonly code: MutationErrorCode) {
    super(`Mutation rejected: ${code}`);
    this.name = 'MutationRejectedError';
  }
}

export interface MutationGuardInput {
  /** Double-submit token forwarded from the client (`useCsrfToken()`). */
  csrfToken: string | undefined;
}

/**
 * Server Action entry guard. Call this before any auth/role check so a
 * cross-origin request never reaches business logic.
 */
export async function assertMutationAllowed(input: MutationGuardInput): Promise<void> {
  await assertSameOrigin();
  const cookieToken = await readCsrfCookie();
  if (!csrfTokensMatch(cookieToken, input.csrfToken)) {
    throw new MutationRejectedError('csrf_invalid');
  }
}

/** Origin/Host check only — used by the login Route Handler, which has no cookie yet. */
export async function assertSameOrigin(): Promise<void> {
  const headerStore = await headers();
  const origin = headerStore.get('origin');
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host');
  const forwardedProto = headerStore.get('x-forwarded-proto');

  let originProtocol: string | null = null;
  if (origin) {
    try {
      originProtocol = new URL(origin).protocol;
    } catch {
      originProtocol = null;
    }
  }

  const allowed = isAllowedOrigin({
    origin,
    host,
    // When no proxy sets the header we fall back to the presented protocol so
    // the comparison is host-bound; HTTPS downgrade is covered by `Secure`
    // cookies, and `ADMIN_ALLOWED_ORIGIN` pins the exact origin in production.
    forwardedProto: forwardedProto ?? originProtocol,
    allowedOrigin: getEnv().ADMIN_ALLOWED_ORIGIN,
  });

  if (!allowed) {
    throw new MutationRejectedError('origin_invalid');
  }
}

/** True when a thrown value is a guard rejection (mapped to a localized message). */
export function isMutationRejection(error: unknown): error is MutationRejectedError {
  return error instanceof MutationRejectedError;
}
