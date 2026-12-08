import 'server-only';
import { cookies } from 'next/headers';

import { getEnv, shouldUseSecureCookies } from '@admin/env';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  type SessionPayload,
  type StaffRole,
  verifySession,
} from '@admin/server/session-cookie';

export class UnauthenticatedError extends Error {
  readonly code = 'unauthenticated' as const;

  constructor() {
    super('No valid admin session');
    this.name = 'UnauthenticatedError';
  }
}

export class ForbiddenError extends Error {
  readonly code = 'forbidden' as const;

  constructor(message = 'Insufficient role for this action') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/**
 * Reads and cryptographically verifies the session cookie. Never trust data that
 * has not gone through `verifySession`; the backend still authorizes every call.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySession(raw, getEnv().ADMIN_SESSION_SECRET);
}

export async function requireStaff(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new UnauthenticatedError();
  }
  return session;
}

export async function requireRole(...roles: readonly StaffRole[]): Promise<SessionPayload> {
  const session = await requireStaff();
  if (!roles.includes(session.role)) {
    throw new ForbiddenError(`Role "${session.role}" cannot perform this action`);
  }
  return session;
}

export async function requireAdmin(): Promise<SessionPayload> {
  return requireRole('admin');
}

export async function readCsrfCookie(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(CSRF_COOKIE_NAME)?.value;
}

export async function writeCsrfCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(CSRF_COOKIE_NAME, token, {
    httpOnly: false, // double-submit token must be readable by the browser form helper
    secure: shouldUseSecureCookies(),
    sameSite: 'lax',
    path: '/',
    maxAge: getEnv().ADMIN_SESSION_TTL_SECONDS,
  });
}

export async function writeSessionCookie(payload: SessionPayload): Promise<void> {
  const cookieStore = await cookies();
  const { signSession } = await import('@admin/server/session-cookie');
  const value = await signSession(payload, getEnv().ADMIN_SESSION_SECRET);
  const maxAge = Math.max(0, payload.expiresAt - Math.floor(Date.now() / 1000));
  cookieStore.set(SESSION_COOKIE_NAME, value, {
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: 'lax',
    path: '/',
    maxAge,
  });
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();
  const options = {
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 0,
  };
  cookieStore.set(SESSION_COOKIE_NAME, '', options);
  cookieStore.set(CSRF_COOKIE_NAME, '', { ...options, httpOnly: false });
}

export function buildSessionPayload(input: {
  token: string;
  user: { public_id: string; display_name: string; role: StaffRole };
  ttlSeconds: number;
  nowMs?: number;
}): SessionPayload {
  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000);
  return {
    token: input.token,
    userPublicId: input.user.public_id,
    displayName: input.user.display_name,
    role: input.user.role,
    issuedAt: nowSeconds,
    expiresAt: nowSeconds + input.ttlSeconds,
  };
}
