import 'server-only';

import { createApiClient } from '@scholarbot/api-client';

import { getAdminApiBaseUrl, getPublicApiBaseUrl } from '@admin/env';
import { getSession, requireStaff } from '@admin/server/session';
import type { SessionPayload } from '@admin/server/session-cookie';

/**
 * Server-side API client (BFF).
 *
 * Every Server Component, Server Action and Route Handler talks to the backend
 * through this factory so three invariants hold everywhere:
 *  - the bearer token comes from the verified httpOnly session cookie only;
 *  - admin data is never cached (`no-store`), while revalidation tags are
 *    attached so a mutation can invalidate exactly what it touched;
 *  - one timeout, one base URL, one place to add request headers.
 */

export type ServerApiClient = ReturnType<typeof createApiClient>;

/** Revalidation tags, one per admin surface. Actions call `revalidateTag(tag)`. */
export const ADMIN_CACHE_TAGS = {
  users: 'admin:users',
  subscriptions: 'admin:subscriptions',
  orders: 'admin:orders',
  payments: 'admin:payments',
  lessons: 'admin:lessons',
  ingestion: 'admin:ingestion',
  channelPosts: 'admin:channel-posts',
  llmRequests: 'admin:llm-requests',
  feedback: 'admin:feedback',
  plans: 'admin:plans',
  auditLog: 'admin:audit-log',
  overview: 'admin:overview',
} as const;

export type AdminCacheTag = (typeof ADMIN_CACHE_TAGS)[keyof typeof ADMIN_CACHE_TAGS];

const REQUEST_TIMEOUT_MS = 15_000;

function createServerFetch(tags: readonly string[]): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const headers = new Headers(init?.headers);
    if (!headers.has('accept')) {
      headers.set('accept', 'application/json');
    }
    try {
      return await fetch(input, {
        ...init,
        headers,
        signal: init?.signal ?? controller.signal,
        // Admin data is per-user and never cacheable across sessions.
        cache: 'no-store',
        ...(tags.length > 0 ? { next: { tags: [...tags] } } : {}),
      });
    } finally {
      clearTimeout(timeout);
    }
  };
}

export function createServerApiClient(options: {
  token?: string | null;
  tags?: readonly string[];
  /** `public` targets `/api/v1` (login, logout, `me`); the default is `/admin/v1`. */
  surface?: 'admin' | 'public';
}): ServerApiClient {
  return createApiClient({
    baseUrl: options.surface === 'public' ? getPublicApiBaseUrl() : getAdminApiBaseUrl(),
    getToken: () => options.token ?? null,
    fetchImpl: createServerFetch(options.tags ?? []),
  });
}

/** Client with the current staff token, when a session exists (used by login/logout). */
export async function getServerApiClient(
  tags: readonly string[] = [],
): Promise<{ client: ServerApiClient; session: SessionPayload | null }> {
  const session = await getSession();
  return {
    client: createServerApiClient({ token: session?.token ?? null, tags }),
    session,
  };
}

/**
 * Client for authenticated screens. Re-checks the role even though the proxy
 * already gated the request: route handlers and actions are reachable in ways
 * the proxy matcher does not cover (e.g. direct RSC requests).
 */
export async function requireServerApiClient(
  tags: readonly string[] = [],
): Promise<{ client: ServerApiClient; session: SessionPayload }> {
  const session = await requireStaff();
  return {
    client: createServerApiClient({ token: session.token, tags }),
    session,
  };
}

/**
 * Client for reference data the backend publishes without a session.
 *
 * The plan catalogue lives on the public API (`GET /api/v1/plans`), not under
 * `/admin/v1`, because students read the same rows on the pricing screen. The
 * dashboard still goes through this app's server client — same timeout, same
 * cache policy, same tag — rather than calling the endpoint from a component, so
 * a future move of the catalogue behind the admin prefix is a one-line change
 * here. The staff token is forwarded when present: the endpoint ignores it today
 * and will keep working if it ever becomes authenticated.
 */
export async function requirePublicApiClient(
  tags: readonly string[] = [],
): Promise<{ client: ServerApiClient; session: SessionPayload }> {
  const session = await requireStaff();
  return {
    client: createApiClient({
      baseUrl: getPublicApiBaseUrl(),
      getToken: () => session.token,
      fetchImpl: createServerFetch(tags),
    }),
    session,
  };
}
