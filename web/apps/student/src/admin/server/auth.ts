import 'server-only';

import { isApiError } from '@scholarbot/api-client';
import { z } from 'zod';

import type { LoginFormValues } from '@admin/features/auth';
import { createServerApiClient } from '@admin/server/api';
import { getEnv } from '@admin/env';
import {
  buildSessionPayload,
  clearAuthCookies,
  writeCsrfCookie,
  writeSessionCookie,
} from '@admin/server/session';
import {
  createCsrfToken,
  staffRoleFromPermissions,
  type SessionPayload,
} from '@admin/server/session-cookie';

/**
 * Admin credential exchange.
 *
 * The Next.js Route Handler never authenticates by itself: it validates the
 * payload with Zod, forwards the credentials to the backend, and only when the
 * backend returns a token + user does it mint the opaque session cookie. There
 * is no hard-coded credential path — in any environment the backend decides.
 *
 * Login is the same for every user (students too). Whether the account may use
 * this dashboard is decided by the permissions the backend returns:
 *   POST {ADMIN_API_BASE_URL}/api/v1/auth/login
 *   body    { "login": email or phone, "password": string }
^ *   200     { "data": { "token": string, "expires_at": string,
 *                       "user": { "public_id", "display_name", "role", "permissions": string[] } } }
 */

const LOGIN_PATH = 'auth/login';
const ME_PATH = 'me';

export type LoginInput = LoginFormValues;

const backendUserSchema = z.object({
  public_id: z.string().min(1),
  display_name: z.string().min(1),
  permissions: z.array(z.string()).default([]),
});

// The API client already unwraps the `{ data }` envelope.
const loginResponseSchema = z.object({
  token: z.string().min(1),
  user: backendUserSchema.optional(),
});

export type LoginErrorCode =
  'invalid_credentials' | 'forbidden' | 'rate_limited' | 'upstream_error';

export class LoginError extends Error {
  constructor(readonly code: LoginErrorCode) {
    super(`Admin login failed: ${code}`);
    this.name = 'LoginError';
  }
}

function readBackendUser(payload: unknown): z.infer<typeof backendUserSchema> | null {
  const parsed = backendUserSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

/**
 * Verifies credentials with the backend and establishes the cookie session.
 * Returns the session payload (the caller only needs the role/display name).
 */
export async function loginWithCredentials(input: LoginInput): Promise<SessionPayload> {
  const client = createServerApiClient({ tags: [], surface: 'public' });

  let payload: unknown;
  try {
    payload = await client.post<unknown>(LOGIN_PATH, {
      login: input.login,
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

  const { token } = parsed.data;
  let user = parsed.data.user ?? null;
  if (!user) {
    const mePayload = await client
      .get<unknown>(ME_PATH, {
        headers: { authorization: `Bearer ${token}` },
      })
      .catch(() => null);
    user = mePayload ? readBackendUser(mePayload) : null;
  }
  if (!user) {
    throw new LoginError('upstream_error');
  }

  const role = staffRoleFromPermissions(user.permissions);
  if (!role) {
    // Authenticated, but the account's roles do not open the dashboard. Drop the
    // backend session rather than leave an unused token alive.
    await createServerApiClient({ token, tags: [], surface: 'public' })
      .post('auth/logout', {})
      .catch(() => undefined);
    throw new LoginError('forbidden');
  }

  const env = getEnv();
  const session = buildSessionPayload({
    token,
    user: { public_id: user.public_id, display_name: user.display_name, role },
    ttlSeconds: env.ADMIN_SESSION_TTL_SECONDS,
  });
  await writeSessionCookie(session);
  await writeCsrfCookie(createCsrfToken());
  return session;
}

/** Best-effort backend logout; local cookies are always cleared. */
export async function logoutSession(token: string | null): Promise<void> {
  if (token) {
    try {
      const client = createServerApiClient({ token, tags: [], surface: 'public' });
      await client.post('auth/logout', {});
    } catch {
      // A failed backend logout must never keep the browser signed in.
    }
  }
  await clearAuthCookies();
}
