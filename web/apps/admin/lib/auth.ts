import 'server-only';

import { isApiError } from '@scholarbot/api-client';
import { z } from 'zod';

import { createServerApiClient } from '@/lib/api-server';
import { getEnv } from '@/lib/env';
import {
  buildSessionPayload,
  clearAuthCookies,
  writeCsrfCookie,
  writeSessionCookie,
} from '@/lib/session';
import { createCsrfToken, type SessionPayload, type StaffRole } from '@/lib/session-cookie';

/**
 * Admin credential exchange.
 *
 * The Next.js Route Handler never authenticates by itself: it validates the
 * payload with Zod, forwards the credentials to the backend, and only when the
 * backend returns a token + user does it mint the opaque session cookie. There
 * is no hard-coded credential path — in any environment the backend decides.
 *
 * Backend contract assumed here (single adapter point; adjust `LOGIN_PATH` if
 * the API publishes a different admin login route):
 *   POST {ADMIN_API_BASE_URL}/admin/v1/auth/login
 *   body    { "email": string, "password": string }
 *   200     { "data": { "access_token": string, "expires_in"?: number,
 *                       "user"?: { "public_id", "display_name", "role" } } }
 */

const LOGIN_PATH = 'auth/login';
const ME_PATH = 'auth/me';

export const loginInputSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'validation.required')
    .max(254)
    .email('validation.email'),
  password: z.string().min(1, 'validation.required').max(200, 'validation.maxLength'),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

const backendUserSchema = z.object({
  public_id: z.string().min(1),
  display_name: z.string().min(1),
  role: z.string().min(1),
});

const loginResponseSchema = z.object({
  data: z.object({
    access_token: z.string().min(1).optional(),
    token: z.string().min(1).optional(),
    expires_in: z.coerce.number().int().positive().optional(),
    user: backendUserSchema.optional(),
  }),
});

export type LoginErrorCode =
  | 'invalid_credentials'
  | 'forbidden'
  | 'rate_limited'
  | 'upstream_error';

export class LoginError extends Error {
  constructor(readonly code: LoginErrorCode) {
    super(`Admin login failed: ${code}`);
    this.name = 'LoginError';
  }
}

/**
 * Maps backend role names to the two admin roles this app understands.
 * Anything else (e.g. `student`) is denied — least privilege by default.
 */
export function toStaffRole(value: string): StaffRole | null {
  switch (value.trim().toLowerCase()) {
    case 'admin':
    case 'administrator':
    case 'super_admin':
      return 'admin';
    case 'support':
    case 'staff':
    case 'agent':
      return 'support';
    default:
      return null;
  }
}

function readBackendUser(payload: unknown): z.infer<typeof backendUserSchema> | null {
  const direct = backendUserSchema.safeParse(payload);
  if (direct.success) {
    return direct.data;
  }
  const wrapped = z.object({ data: backendUserSchema }).safeParse(payload);
  return wrapped.success ? wrapped.data.data : null;
}

/**
 * Verifies credentials with the backend and establishes the cookie session.
 * Returns the session payload (the caller only needs the role/display name).
 */
export async function loginWithCredentials(input: LoginInput): Promise<SessionPayload> {
  const client = createServerApiClient({ tags: [] });

  let payload: unknown;
  try {
    payload = await client.post<unknown>(LOGIN_PATH, {
      email: input.email,
      password: input.password,
    });
  } catch (error) {
    if (isApiError(error)) {
      if (error.status === 401 || error.code === 'unauthenticated') {
        throw new LoginError('invalid_credentials');
      }
      if (error.status === 403 || error.code === 'forbidden') {
        throw new LoginError('forbidden');
      }
      if (error.status === 429 || error.code === 'rate_limited') {
        throw new LoginError('rate_limited');
      }
    }
    throw new LoginError('upstream_error');
  }

  const parsed = loginResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new LoginError('upstream_error');
  }

  const body = parsed.data.data;
  const token = body.access_token ?? body.token;
  if (!token) {
    throw new LoginError('upstream_error');
  }

  let user = body.user ?? null;
  if (!user) {
    // Older backends return only a token; resolve the identity from `me`.
    const mePayload = await client.get<unknown>(ME_PATH, {
      headers: { authorization: `Bearer ${token}` },
    }).catch(() => null);
    user = mePayload ? readBackendUser(mePayload) : null;
  }
  if (!user) {
    throw new LoginError('upstream_error');
  }

  const role = toStaffRole(user.role);
  if (!role) {
    // Authenticated but not staff: do not create a session at all.
    throw new LoginError('forbidden');
  }

  const env = getEnv();
  const ttlSeconds =
    body.expires_in && body.expires_in > 0
      ? Math.min(body.expires_in, env.ADMIN_SESSION_TTL_SECONDS)
      : env.ADMIN_SESSION_TTL_SECONDS;

  const session = buildSessionPayload({
    token,
    // `buildSessionPayload` requires the narrowed staff role; `toStaffRole`
    // above rejected every non-staff account, so this is the same value.
    user: { public_id: user.public_id, display_name: user.display_name, role },
    ttlSeconds,
  });
  await writeSessionCookie(session);
  await writeCsrfCookie(createCsrfToken());
  return session;
}

/** Best-effort backend logout; local cookies are always cleared. */
export async function logoutSession(token: string | null): Promise<void> {
  if (token) {
    try {
      const client = createServerApiClient({ token, tags: [] });
      await client.post('auth/logout', {});
    } catch {
      // A failed backend logout must never keep the browser signed in.
    }
  }
  await clearAuthCookies();
}
